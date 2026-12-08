const { spawnSync } = require('node:child_process')
const { existsSync, readdirSync } = require('node:fs')
const { extractFile } = require('@electron/asar')
const { join } = require('node:path')

const requiredEntitlements = [
  'com.apple.security.cs.allow-jit',
  'com.apple.security.cs.allow-unsigned-executable-memory',
  'com.apple.security.cs.disable-library-validation'
]

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.error) {
    throw result.error
  }
  if (result.status !== 0) {
    const error = new Error(`${command} exited with status ${result.status}`)
    error.stdout = result.stdout
    error.stderr = result.stderr
    throw error
  }
  return `${result.stdout || ''}${result.stderr || ''}`
}

function readPlistValue(plistPath, key, runner) {
  return runner('/usr/bin/plutil', ['-extract', key, 'raw', plistPath]).trim()
}

function readSigningIdentifier(bundlePath, runner) {
  const output = runner('/usr/bin/codesign', ['-d', '--verbose=4', bundlePath])
  const identifier = output.match(/Identifier=(.+)/)?.[1]?.trim()
  if (!identifier) throw new Error(`codesign did not report an identifier for ${bundlePath}`)
  if (!/flags=.*runtime/i.test(output)) throw new Error(`Hardened Runtime is not enabled for ${bundlePath}`)
  if (!/Info\.plist entries=\d+/.test(output)) throw new Error(`Info.plist is not sealed for ${bundlePath}`)
  return identifier
}

function findHelperApps(directory) {
  if (!existsSync(directory)) {
    return []
  }

  const apps = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory() && entry.name.endsWith('.app')) {
      apps.push(path)
    }
  }
  return apps
}

function verifyBundleIdentifier(bundlePath, expectedAppId, isHelper, runner) {
  const plistPath = join(bundlePath, 'Contents', 'Info.plist')
  const bundleId = readPlistValue(plistPath, 'CFBundleIdentifier', runner)
  const signingId = readSigningIdentifier(bundlePath, runner)

  if (bundleId !== signingId) {
    throw new Error(`Info.plist and signing identifier differ for ${bundlePath}`)
  }

  if (isHelper ? !bundleId.startsWith(`${expectedAppId}.helper`) : bundleId !== expectedAppId) {
    throw new Error(`Unexpected bundle identifier for ${bundlePath}: ${bundleId}`)
  }

}

function verifyArchitecture(bundlePath, expectedArch, runner) {
  const plistPath = join(bundlePath, 'Contents', 'Info.plist')
  const executable = join(bundlePath, 'Contents', 'MacOS', readPlistValue(plistPath, 'CFBundleExecutable', runner))
  const architectures = runner('/usr/bin/lipo', ['-archs', executable]).trim().split(/\s+/)
  const expected = expectedArch === 'x64' ? ['x86_64'] : expectedArch === 'universal' ? ['arm64', 'x86_64'] : [expectedArch]

  for (const architecture of expected) {
    if (!architectures.includes(architecture)) {
      throw new Error(`Expected ${architecture} architecture in ${executable}, found ${architectures.join(', ')}`)
    }
  }
}

function verifyEntitlements(appPath, runner) {
  const output = runner('/usr/bin/codesign', ['-d', '--entitlements', ':-', appPath])

  for (const entitlement of requiredEntitlements) {
    if (!new RegExp(`<key>${entitlement}</key>\\s*<true\\s*/>`).test(output)) {
      throw new Error(`Missing enabled entitlement: ${entitlement}`)
    }
  }
}

function verifyVersion(appPath, expectedVersion, runner, readAsarFile) {
  const infoPlist = join(appPath, 'Contents', 'Info.plist')
  const plistVersion = readPlistValue(infoPlist, 'CFBundleShortVersionString', runner)
  if (plistVersion !== expectedVersion) throw new Error(`Unexpected application version in ${infoPlist}`)
  const asarPath = join(appPath, 'Contents', 'Resources', 'app.asar')
  const packageVersion = JSON.parse(readAsarFile(asarPath, 'package.json')).version
  if (packageVersion !== plistVersion) throw new Error(`app.asar package version differs from ${infoPlist}`)
}

function verifyPackage({ appPath, expectedAppId, expectedArch, expectedVersion, runner = run, readAsarFile = extractFile }) {
  runner('/usr/bin/codesign', ['--verify', '--deep', '--strict', appPath])
  verifyBundleIdentifier(appPath, expectedAppId, false, runner)
  const helpers = findHelperApps(join(appPath, 'Contents', 'Frameworks'))
  if (helpers.length === 0) throw new Error(`No helper applications found in ${appPath}`)
  for (const helper of helpers) {
    verifyBundleIdentifier(helper, expectedAppId, true, runner)
    verifyArchitecture(helper, expectedArch, runner)
  }
  verifyVersion(appPath, expectedVersion, runner, readAsarFile)
  verifyArchitecture(appPath, expectedArch, runner)
  verifyEntitlements(appPath, runner)
}

function parseArguments(argumentsList) {
  const values = {}
  for (let index = 0; index < argumentsList.length; index += 2) {
    values[argumentsList[index]] = argumentsList[index + 1]
  }
  return values
}

if (require.main === module) {
  const options = parseArguments(process.argv.slice(2))
  if (!options['--app'] || !options['--app-id'] || !options['--arch'] || !options['--version']) {
    throw new Error('Usage: node build/verify-package.cjs --app <path> --app-id <id> --arch <arm64|x64|universal> --version <version>')
  }

  verifyPackage({
    appPath: options['--app'],
    expectedAppId: options['--app-id'],
    expectedArch: options['--arch'],
    expectedVersion: options['--version']
  })
}

module.exports = {
  findHelperApps,
  parseArguments,
  verifyPackage
}
