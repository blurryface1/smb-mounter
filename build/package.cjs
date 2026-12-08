const { execFileSync } = require('node:child_process')
const { join, resolve } = require('node:path')
const { build } = require('electron-builder')
const packageJson = require('../package.json')
const { verifyPackage } = require('./verify-package.cjs')

const developerIdPrefix = 'Developer ID Application:'

function findDeveloperIdIdentity(runSecurity = defaultRunSecurity) {
  return runSecurity()
    .split('\n')
    .map(line => line.match(/^\s*\d+\)\s+[A-F0-9]{40}\s+\"([^\"]+)\"/i))
    .find(match => match?.[1].startsWith(developerIdPrefix))?.[1]
}

function defaultRunSecurity() {
  return execFileSync('/usr/bin/security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' })
}

function resolveMacIdentity(environment = process.env, runSecurity = defaultRunSecurity) {
  if (environment.MAC_IDENTITY) {
    return environment.MAC_IDENTITY
  }

  if (environment.CSC_LINK || environment.CSC_NAME) {
    return undefined
  }

  try {
    return findDeveloperIdIdentity(runSecurity) || '-'
  } catch (error) {
    throw new Error(`Unable to discover a Developer ID signing identity: ${error.message}`)
  }
}

function createConfig(identity, afterSign) {
  return {
    ...packageJson.build,
    afterSign,
    mac: {
      ...packageJson.build.mac,
      ...(identity === undefined ? {} : { identity })
    }
  }
}

function buildOptions(mode, config) {
  if (mode === 'pack') {
    return { config, mac: [], dir: true, publish: 'never' }
  }

  if (mode === 'dist') {
    return { config, mac: [], publish: 'never' }
  }

  if (mode === 'universal') {
    return { config, mac: [], universal: true, publish: 'never' }
  }

  throw new Error(`Unsupported packaging mode: ${mode}`)
}

function expectedArch(mode) {
  return mode === 'universal' ? 'universal' : process.arch
}

function createAfterSignVerifier(expected, verifiedApps, verifier = verifyPackage) {
  return context => {
    const appPath = join(context.appOutDir, `${packageJson.build.productName}.app`)
    verifier({ appPath, ...expected })
    verifiedApps.add(resolve(appPath))
  }
}

async function packageMacApp(mode) {
  const identity = resolveMacIdentity()
  const verifiedApps = new Set()
  const expected = {
    expectedAppId: packageJson.build.appId,
    expectedArch: expectedArch(mode),
    expectedVersion: packageJson.version
  }
  const config = createConfig(identity, createAfterSignVerifier(expected, verifiedApps))
  await build(buildOptions(mode, config))
  if (verifiedApps.size === 0) throw new Error('electron-builder did not sign and verify an application bundle for this build')
}

if (require.main === module) {
  const mode = process.argv[2]
  packageMacApp(mode).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}

module.exports = {
  createAfterSignVerifier,
  createConfig,
  findDeveloperIdIdentity,
  resolveMacIdentity
}
