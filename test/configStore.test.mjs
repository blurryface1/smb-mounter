import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import Module from 'node:module'

const require = createRequire(import.meta.url)

function loadConfigStore(homePath) {
  const modulePath = require.resolve('../out-test/core/configStore.js')
  const originalLoad = Module._load

  delete require.cache[modulePath]
  Module._load = (request, parent, isMain) => {
    if (request === 'electron') {
      return { app: { getPath: () => homePath } }
    }
    if (request === './crypto') {
      return { encrypt: value => value, decrypt: value => value }
    }
    return originalLoad(request, parent, isMain)
  }

  try {
    return require(modulePath)
  } finally {
    Module._load = originalLoad
  }
}

test('restricts existing config directory and file permissions', () => {
  const homePath = mkdtempSync(join(tmpdir(), 'smb-mounter-config-'))
  const configDir = join(homePath, '.smb-mounter')
  const configFile = join(configDir, 'config.json')

  try {
    mkdirSync(configDir, { mode: 0o777 })
    writeFileSync(configFile, '{"mounts":[],"settings":{}}', { mode: 0o666 })
    const { saveConfig } = loadConfigStore(homePath)

    saveConfig({ mounts: [], settings: {} })

    assert.equal(statSync(configDir).mode & 0o777, 0o700)
    assert.equal(statSync(configFile).mode & 0o777, 0o600)
  } finally {
    rmSync(homePath, { recursive: true, force: true })
  }
})

test('corrects the common /User/Shared mount path typo when loading and saving', () => {
  const homePath = mkdtempSync(join(tmpdir(), 'smb-mounter-config-'))
  const configDir = join(homePath, '.smb-mounter')
  const configFile = join(configDir, 'config.json')
  const storedMount = {
    id: 'mount-1',
    name: '文件',
    server: 'nas.local',
    shareName: '文件',
    username: 'admin',
    mountPath: '/User/Shared/SMB/文件',
    autoMount: false,
    autoRetry: false,
    retryInterval: 30,
    createdAt: 1,
    updatedAt: 1
  }

  try {
    mkdirSync(configDir)
    writeFileSync(configFile, JSON.stringify({
      mounts: [storedMount],
      settings: { defaultMountPath: '/User/Shared/SMB' }
    }))
    const configStore = loadConfigStore(homePath)

    const loaded = configStore.loadConfig()
    const added = configStore.addMount({
      ...storedMount,
      id: undefined,
      createdAt: undefined,
      updatedAt: undefined,
      name: '文件2',
      shareName: '文件2',
      mountPath: '/User/Shared/SMB/文件2',
      password: 'secret'
    })

    assert.equal(loaded.mounts[0].mountPath, '/Users/Shared/SMB/文件')
    assert.equal(loaded.settings.defaultMountPath, '/Users/Shared/SMB')
    assert.equal(added.mountPath, '/Users/Shared/SMB/文件2')
  } finally {
    rmSync(homePath, { recursive: true, force: true })
  }
})

test('rejects duplicate share identities after host and case normalization', () => {
  const homePath = mkdtempSync(join(tmpdir(), 'smb-mounter-config-'))

  try {
    const configStore = loadConfigStore(homePath)
    configStore.addMount({
      name: '文件',
      server: 'nas.local',
      shareName: '文件',
      username: 'admin',
      mountPath: '/Users/Shared/SMB/文件',
      autoMount: false,
      autoRetry: false,
      retryInterval: 30,
      password: 'secret'
    })

    assert.throws(() => configStore.addMount({
      name: '文件副本',
      server: 'NAS.local.',
      shareName: '文件',
      username: 'Admin',
      mountPath: '/Users/Shared/SMB/文件副本',
      autoMount: false,
      autoRetry: false,
      retryInterval: 30
    }), /already exists/)

    assert.throws(() => configStore.addMount({
      name: '其他共享',
      server: 'other.local',
      shareName: '其他',
      username: 'admin',
      mountPath: '/Users/Shared/SMB/文件/',
      autoMount: false,
      autoRetry: false,
      retryInterval: 30
    }), /already used by "文件"/)
  } finally {
    rmSync(homePath, { recursive: true, force: true })
  }
})

test('writes the config atomically without temporary files or loose permissions', () => {
  const homePath = mkdtempSync(join(tmpdir(), 'smb-mounter-config-'))
  const configDir = join(homePath, '.smb-mounter')
  const configFile = join(configDir, 'config.json')

  try {
    const { saveConfig } = loadConfigStore(homePath)
    saveConfig({ mounts: [], settings: {} })

    assert.deepEqual(JSON.parse(readFileSync(configFile, 'utf-8')), { mounts: [], settings: {} })
    assert.equal(statSync(configFile).mode & 0o777, 0o600)
    assert.equal(statSync(configDir).mode & 0o777, 0o700)
    assert.deepEqual(readdirSync(configDir), ['config.json'])
  } finally {
    rmSync(homePath, { recursive: true, force: true })
  }
})

test('backs up a corrupt config file and falls back to safe defaults', () => {
  const homePath = mkdtempSync(join(tmpdir(), 'smb-mounter-config-'))
  const configDir = join(homePath, '.smb-mounter')
  const brokenJson = '{"mounts":[{"id":"mount-1"'
  const originalConsoleError = console.error

  try {
    mkdirSync(configDir)
    writeFileSync(join(configDir, 'config.json'), brokenJson)
    console.error = () => undefined
    const { loadConfig } = loadConfigStore(homePath)

    const loaded = loadConfig()

    assert.deepEqual(loaded.mounts, [])
    assert.equal(loaded.settings.defaultMountPath, '/Users/Shared/SMB')
    assert.equal(loaded.settings.checkInterval, 30)
    assert.equal(readFileSync(join(configDir, 'config.json.corrupt'), 'utf-8'), brokenJson)
    assert.equal(statSync(join(configDir, 'config.json.corrupt')).mode & 0o777, 0o600)
  } finally {
    console.error = originalConsoleError
    rmSync(homePath, { recursive: true, force: true })
  }
})

test('derives hasPassword for renderer payloads without leaking stored secrets', () => {
  const homePath = mkdtempSync(join(tmpdir(), 'smb-mounter-config-'))

  try {
    const { toRendererAppConfig, toRendererMountConfig } = loadConfigStore(homePath)
    const mount = {
      id: 'mount-1',
      name: '文件',
      server: 'nas.local',
      shareName: '文件',
      username: 'admin',
      mountPath: '/Users/Shared/SMB/文件',
      autoMount: true,
      autoRetry: false,
      retryInterval: 30,
      createdAt: 1,
      updatedAt: 1,
      encryptedPassword: 'encrypted-value'
    }

    const rendererMount = toRendererMountConfig(mount)

    assert.equal('encryptedPassword' in rendererMount, false)
    assert.equal(rendererMount.hasPassword, true)
    assert.equal(rendererMount.name, '文件')

    const rendererConfig = toRendererAppConfig({
      mounts: [mount, { ...mount, id: 'mount-2', name: '备份', encryptedPassword: undefined }],
      settings: { defaultMountPath: '/Users/Shared/SMB' }
    })

    assert.deepEqual(rendererConfig.mounts.map(item => item.hasPassword), [true, false])
    assert.equal(rendererConfig.mounts.some(item => 'encryptedPassword' in item), false)
    assert.deepEqual(rendererConfig.settings, { defaultMountPath: '/Users/Shared/SMB' })
  } finally {
    rmSync(homePath, { recursive: true, force: true })
  }
})

test('clamps legacy and out-of-range windowBounds to shared window limits', () => {
  const homePath = mkdtempSync(join(tmpdir(), 'smb-mounter-config-'))
  const configDir = join(homePath, '.smb-mounter')

  try {
    mkdirSync(configDir)
    writeFileSync(join(configDir, 'config.json'), JSON.stringify({
      mounts: [],
      settings: { windowBounds: { width: 560, height: 420 } }
    }))
    const configStore = loadConfigStore(homePath)

    const loaded = configStore.loadConfig()
    assert.deepEqual(loaded.settings.windowBounds, { width: 720, height: 500 })

    const updatedMax = configStore.updateSettings({ windowBounds: { width: 4000, height: 3000 } })
    assert.deepEqual(updatedMax.windowBounds, { width: 2400, height: 1800 })

    const updatedValid = configStore.updateSettings({ windowBounds: { width: 900.4, height: 610.6 } })
    assert.deepEqual(updatedValid.windowBounds, { width: 900, height: 611 })
  } finally {
    rmSync(homePath, { recursive: true, force: true })
  }
})
