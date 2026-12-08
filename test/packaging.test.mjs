import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  createAfterSignVerifier,
  createConfig,
  findDeveloperIdIdentity,
  resolveMacIdentity
} = require('../build/package.cjs')
const { verifyPackage } = require('../build/verify-package.cjs')

const appId = 'com.smbmounter.app'
const version = '1.0.9'

function createBundleFixture() {
  const directory = mkdtempSync(join(tmpdir(), 'smb-mounter-package-'))
  const appPath = join(directory, 'SMB Mounter.app')
  mkdirSync(join(appPath, 'Contents', 'Frameworks', 'SMB Mounter Helper.app'), { recursive: true })
  return { appPath, cleanup: () => rmSync(directory, { recursive: true, force: true }) }
}

function createRunner(appPath, failure) {
  return (command, args) => {
    const target = args.at(-1)
    if (command === '/usr/bin/codesign' && args[0] === '--verify') {
      if (failure === 'signature') throw new Error('signature invalid')
      return ''
    }
    if (command === '/usr/bin/codesign' && args.includes('--entitlements')) {
      const value = failure === 'entitlement' ? 'false' : 'true'
      return requiredEntitlements.map(key => `<key>${key}</key><${value}/>`).join('')
    }
    if (command === '/usr/bin/codesign') {
      const isHelper = target.includes('Helper.app')
      const identifier = failure === 'identity' ? 'com.example.wrong' : isHelper ? `${appId}.helper` : appId
      return `Identifier=${identifier}\nflags=0x10000(runtime)\nInfo.plist entries=35`
    }
    if (command === '/usr/bin/lipo') return failure === 'architecture' ? 'arm64' : 'arm64 x86_64'
    if (command === '/usr/bin/plutil' && args[1] === 'CFBundleIdentifier') {
      return target.includes('Helper.app') ? `${appId}.helper` : appId
    }
    if (command === '/usr/bin/plutil' && args[1] === 'CFBundleExecutable') return target.includes('Helper.app') ? 'Helper' : 'SMB Mounter'
    if (command === '/usr/bin/plutil' && args[1] === 'CFBundleShortVersionString') {
      return failure === 'version' ? '9.9.9' : version
    }
    if (command === '/usr/bin/plutil') return '<plist/>'
    throw new Error(`Unexpected command: ${command} ${args.join(' ')}`)
  }
}

const requiredEntitlements = [
  'com.apple.security.cs.allow-jit',
  'com.apple.security.cs.allow-unsigned-executable-memory',
  'com.apple.security.cs.disable-library-validation'
]

function verifyFixture(appPath, failure) {
  verifyPackage({
    appPath,
    expectedAppId: appId,
    expectedArch: 'universal',
    expectedVersion: version,
    runner: createRunner(appPath, failure),
    readAsarFile: () => JSON.stringify({ version })
  })
}

test('uses a valid Developer ID identity from the keychain', () => {
  const identity = findDeveloperIdIdentity(() => [
    '  1) 1234567890ABCDEF1234567890ABCDEF12345678 "Developer ID Application: Example (ABCDE12345)"',
    '     1 valid identities found'
  ].join('\n'))

  assert.equal(identity, 'Developer ID Application: Example (ABCDE12345)')
  assert.equal(resolveMacIdentity({}, () => `  1) 1234567890ABCDEF1234567890ABCDEF12345678 "${identity}"`), identity)
})

test('preserves explicit certificate configuration and falls back to complete ad-hoc signing', () => {
  assert.equal(resolveMacIdentity({ MAC_IDENTITY: 'Developer ID Application: Explicit' }), 'Developer ID Application: Explicit')
  assert.equal(resolveMacIdentity({ CSC_LINK: 'certificate.p12' }), undefined)
  assert.equal(resolveMacIdentity({ CSC_NAME: 'Developer ID Application: CI' }), undefined)
  assert.equal(resolveMacIdentity({}, () => ''), '-')
  assert.equal(createConfig('-').mac.identity, '-')
  assert.equal(Object.hasOwn(createConfig(undefined).mac, 'identity'), false)
})

test('verifies only the app path supplied by the current afterSign hook', () => {
  const verifiedApps = new Set()
  const verified = []
  const verifyAfterSign = createAfterSignVerifier({ expectedAppId: appId }, verifiedApps, options => verified.push(options))
  verifyAfterSign({ appOutDir: '/tmp/current-build/mac-universal' })

  assert.deepEqual(verified, [{ appPath: '/tmp/current-build/mac-universal/SMB Mounter.app', expectedAppId: appId }])
  assert.deepEqual([...verifiedApps], ['/tmp/current-build/mac-universal/SMB Mounter.app'])
})

test('package verification rejects broken signed-bundle gates', () => {
  const fixture = createBundleFixture()
  try {
    verifyFixture(fixture.appPath)
    for (const failure of ['signature', 'identity', 'version', 'architecture', 'entitlement']) {
      assert.throws(() => verifyFixture(fixture.appPath, failure), Error)
    }
  } finally {
    fixture.cleanup()
  }
})
