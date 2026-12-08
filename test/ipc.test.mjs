import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import Module from 'node:module'

const require = createRequire(import.meta.url)

function loadIPC(
  handlers,
  showOpenDialog,
  defaultMountPath = '/Users/Shared/SMB',
  openExternal = async () => {},
  overrides = {}
) {
  const modulePath = require.resolve('../out-test/main/ipc.js')
  const originalLoad = Module._load
  const dependencies = {
    '../core/mountManager': { mountManager: {} },
    '../core/connectionMonitor': { connectionMonitor: {} },
    '../core/shareDiscovery': {},
    '../core/configStore': {
      getSettings: () => ({ defaultMountPath })
    },
    '../core/detectMounts': {},
    '../core/systemMountMatcher': {},
    './autoLauncher': {},
    '../core/diagnosticLogger': {},
    ...overrides.dependencies
  }
  const shell = {
    openExternal,
    openPath: overrides.openPath ?? (async () => '')
  }

  delete require.cache[modulePath]
  Module._load = (request, parent, isMain) => {
    if (request === 'electron') {
      return {
        BrowserWindow: class {},
        dialog: { showOpenDialog },
        ipcMain: {
          handle(channel, handler) {
            handlers.set(channel, handler)
          }
        },
        shell
      }
    }
    if (parent?.filename === modulePath && request in dependencies) {
      return dependencies[request]
    }
    return originalLoad(request, parent, isMain)
  }

  try {
    return require(modulePath)
  } finally {
    Module._load = originalLoad
  }
}

function toRendererMountConfig(mount) {
  const { encryptedPassword, ...publicFields } = mount
  return { ...publicFields, hasPassword: Boolean(encryptedPassword) }
}

function createStoredMount(overrides = {}) {
  return {
    id: 'mount-1',
    name: '文件',
    server: 'nas.local',
    shareName: '文件',
    username: 'admin',
    mountPath: '/Volumes/文件',
    autoMount: false,
    autoRetry: false,
    retryInterval: 30,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}
test('creates and opens the requested starting directory in the Finder picker', async () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'smb-mounter-picker-'))
  const initialPath = join(temporaryRoot, 'SMB', '文件')
  const handlers = new Map()
  let dialogOptions

  try {
    const { setupIPC } = loadIPC(handlers, async (_window, options) => {
      dialogOptions = options
      return { canceled: true, filePaths: [] }
    })
    setupIPC({})

    const result = await handlers.get('select-directory')({}, initialPath)

    assert.equal(result, null)
    assert.equal(existsSync(initialPath), true)
    assert.equal(dialogOptions.defaultPath, initialPath)
    assert.deepEqual(dialogOptions.properties, ['openDirectory', 'createDirectory'])
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true })
  }
})

test('opens only the fixed Local Network settings link', async () => {
  const handlers = new Map()
  let openedUrl
  const { setupIPC } = loadIPC(
    handlers,
    async () => ({ canceled: true, filePaths: [] }),
    undefined,
    async (url) => {
      openedUrl = url
    }
  )
  setupIPC({})

  const result = await handlers.get('open-local-network-settings')({})

  assert.deepEqual(result, { success: true })
  assert.equal(openedUrl, 'x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork')
})

test('returns a safe error when Local Network settings cannot be opened', async () => {
  const handlers = new Map()
  const { setupIPC } = loadIPC(
    handlers,
    async () => ({ canceled: true, filePaths: [] }),
    undefined,
    async () => {
      throw new Error('sensitive system failure')
    }
  )
  setupIPC({})

  const result = await handlers.get('open-local-network-settings')({})

  assert.deepEqual(result, { success: false, error: 'Unable to open Local Network settings' })
})

test('falls back to the configured mount root when the requested directory is unusable', async () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'smb-mounter-picker-'))
  const blockingFile = join(temporaryRoot, 'blocking-file')
  const fallbackPath = join(temporaryRoot, 'fallback', 'SMB')
  const handlers = new Map()
  let dialogOptions
  writeFileSync(blockingFile, '')

  try {
    const { setupIPC } = loadIPC(handlers, async (_window, options) => {
      dialogOptions = options
      return { canceled: true, filePaths: [] }
    }, fallbackPath)
    setupIPC({})

    await handlers.get('select-directory')({}, join(blockingFile, '文件'))

    assert.equal(existsSync(fallbackPath), true)
    assert.equal(dialogOptions.defaultPath, fallbackPath)
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true })
  }
})

test('never returns stored passwords from mount and config payloads', async () => {
  const handlers = new Map()
  const withPassword = createStoredMount({ encryptedPassword: 'encrypted-value' })
  const withoutPassword = createStoredMount({ id: 'mount-2', name: '备份', mountPath: '/Volumes/备份' })
  const dependencies = {
    '../core/configStore': {
      loadConfig: () => ({ mounts: [withPassword, withoutPassword], settings: { theme: 'system' } }),
      getMounts: () => [withPassword, withoutPassword],
      addMount: () => withPassword,
      updateMount: () => withPassword,
      toRendererMountConfig,
      toRendererAppConfig: config => ({
        mounts: config.mounts.map(toRendererMountConfig),
        settings: config.settings
      })
    },
    '../core/mountManager': {
      mountManager: { resetStatus() {}, removeStatus() {} }
    }
  }
  const { setupIPC } = loadIPC(handlers, async () => ({ canceled: true, filePaths: [] }), undefined, undefined, {
    dependencies
  })
  setupIPC({})

  const config = await handlers.get('get-config')({})
  const mounts = await handlers.get('get-mounts')({})
  const added = await handlers.get('add-mount')({}, createStoredMount())
  const updated = await handlers.get('update-mount')({}, 'mount-1', { name: '文件' })

  for (const payload of [config.mounts[0], mounts[0], added, updated]) {
    assert.equal('encryptedPassword' in payload, false)
    assert.equal(payload.hasPassword, true)
  }
  assert.deepEqual(config.mounts.map(mount => mount.hasPassword), [true, false])
  assert.deepEqual(mounts.map(mount => mount.hasPassword), [true, false])
  assert.deepEqual(config.settings, { theme: 'system' })
})

test('resets mount manager status only on connection-affecting updates and removes on delete', async () => {
  const handlers = new Map()
  const statusCalls = []
  let stored = createStoredMount({ encryptedPassword: 'encrypted-value' })
  const dependencies = {
    '../core/configStore': {
      getMountById: () => stored,
      updateMount: (_id, updates) => {
        stored = { ...stored, ...updates }
        return stored
      },
      deleteMount: () => true,
      toRendererMountConfig
    },
    '../core/mountManager': {
      mountManager: {
        resetStatus(id) {
          statusCalls.push(['reset', id])
        },
        removeStatus(id) {
          statusCalls.push(['remove', id])
        }
      }
    }
  }
  const { setupIPC } = loadIPC(handlers, async () => ({ canceled: true, filePaths: [] }), undefined, undefined, {
    dependencies
  })
  setupIPC({})

  // Display-only rename should not invalidate live status or pending operation
  await handlers.get('update-mount')({}, 'mount-1', { name: '新名称', autoRetry: true })
  assert.deepEqual(statusCalls, [])

  // Changing connection fields or password should reset status
  await handlers.get('update-mount')({}, 'mount-1', { server: 'nas-2.local' })
  await handlers.get('update-mount')({}, 'mount-1', { password: 'new-password' })
  await handlers.get('delete-mount')({}, 'mount-1')

  assert.deepEqual(statusCalls, [['reset', 'mount-1'], ['reset', 'mount-1'], ['remove', 'mount-1']])
})

test('opens a path in Finder only when the live mount table confirms it', async () => {
  const handlers = new Map()
  const openedPaths = []
  const probeState = { result: { ok: false, error: 'mount table unavailable' } }
  const { setupIPC } = loadIPC(handlers, async () => ({ canceled: true, filePaths: [] }), undefined, undefined, {
    dependencies: {
      '../core/smb': {
        probeMountedSMBShares: async () => probeState.result
      }
    },
    openPath: async (path) => {
      openedPaths.push(path)
      return ''
    }
  })
  setupIPC({})

  const unverifiable = await handlers.get('open-path-in-finder')({}, '/Volumes/文件')

  assert.deepEqual(unverifiable, { success: false, error: 'Unable to verify active SMB mounts' })
  assert.deepEqual(openedPaths, [])

  probeState.result = {
    ok: true,
    shares: [{
      server: 'nas.local',
      shareName: '文件',
      username: 'admin',
      mountPath: '/Volumes/文件',
      target: 'nas.local/文件'
    }]
  }

  const unmounted = await handlers.get('open-path-in-finder')({}, '/Volumes/备份')

  assert.deepEqual(unmounted, { success: false, error: 'Share is not currently mounted' })
  assert.deepEqual(openedPaths, [])

  const missing = await handlers.get('open-path-in-finder')({}, '')

  assert.deepEqual(missing, { success: false, error: 'Mount path is required' })
  assert.deepEqual(openedPaths, [])

  const opened = await handlers.get('open-path-in-finder')({}, '/Volumes/文件/子目录')

  assert.deepEqual(opened, { success: true })
  assert.deepEqual(openedPaths, ['/Volumes/文件/子目录'])
})

test('reports network and share validation results for SMB connection tests', async () => {
  const handlers = new Map()
  const probeState = { reachable: false }
  const listedShares = [{ shareName: '文件' }]
  const listCalls = []
  const { setupIPC } = loadIPC(handlers, async () => ({ canceled: true, filePaths: [] }), undefined, undefined, {
    dependencies: {
      '../core/mountDiagnostics': {
        probeSMBServer: async () => (probeState.reachable
          ? { attempted: true, reachable: true, durationMs: 1 }
          : { attempted: true, reachable: false, durationMs: 1, error: 'Network is unreachable' }),
        redactSensitiveText: (text) => text
      },
      '../core/shareDiscovery': {
        listSMBShares: async (input) => {
          listCalls.push(input)
          return listedShares
        }
      }
    }
  })
  setupIPC({})

  const unreachable = await handlers.get('test-smb-connection')({}, {
    server: 'nas.local',
    username: 'admin',
    password: 'secret'
  })

  assert.equal(unreachable.success, false)
  assert.equal(unreachable.stage, 'network')
  assert.equal(unreachable.networkReachable, false)
  assert.equal(unreachable.error, 'Network is unreachable')
  assert.deepEqual(listCalls, [])

  const missingServer = await handlers.get('test-smb-connection')({}, {})

  assert.equal(missingServer.success, false)
  assert.equal(missingServer.error, 'Server is required')

  probeState.reachable = true

  const verified = await handlers.get('test-smb-connection')({}, {
    server: 'nas.local',
    shareName: '文件',
    username: 'admin',
    password: 'secret'
  })

  assert.equal(verified.success, true)
  assert.equal(verified.stage, 'complete')
  assert.equal(verified.networkReachable, true)
  assert.equal(verified.shareFound, true)
  assert.equal(listCalls[0].includeHidden, true)

  const unknownShare = await handlers.get('test-smb-connection')({}, {
    server: 'nas.local',
    shareName: '不存在',
    username: 'admin',
    password: 'secret'
  })

  assert.equal(unknownShare.success, false)
  assert.equal(unknownShare.stage, 'shares')
  assert.equal(unknownShare.shareFound, false)
})

test('syncs validated theme updates to Electron nativeTheme', async () => {
  const handlers = new Map()
  const modulePath = require.resolve('../out-test/main/ipc.js')
  const originalLoad = Module._load
  const mockNativeTheme = { themeSource: 'system' }
  let currentSettings = {
    launchAtLogin: false,
    showNotifications: true,
    defaultMountPath: '/Users/Shared/SMB',
    checkInterval: 30,
    diagnosticMode: false,
    theme: 'system'
  }

  delete require.cache[modulePath]
  Module._load = (request, parent, isMain) => {
    if (request === 'electron') {
      return {
        BrowserWindow: class {},
        dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
        ipcMain: {
          handle(channel, handler) {
            handlers.set(channel, handler)
          }
        },
        nativeTheme: mockNativeTheme,
        shell: { openExternal: async () => undefined, openPath: async () => '' }
      }
    }
    if (parent?.filename === modulePath && request === '../core/configStore') {
      return {
        getSettings: () => ({ ...currentSettings }),
        updateSettings: (updates) => {
          currentSettings = { ...currentSettings, ...updates }
          return currentSettings
        }
      }
    }
    if (parent?.filename === modulePath && request === '../core/mountManager') return { mountManager: {} }
    if (parent?.filename === modulePath && request === '../core/connectionMonitor') return { connectionMonitor: {} }
    if (parent?.filename === modulePath && request === '../core/shareDiscovery') return {}
    if (parent?.filename === modulePath && request === '../core/detectMounts') return {}
    if (parent?.filename === modulePath && request === '../core/systemMountMatcher') return {}
    if (parent?.filename === modulePath && request === './autoLauncher') return {}
    if (parent?.filename === modulePath && request === '../core/diagnosticLogger') return { diagnosticLog: async () => undefined }
    if (parent?.filename === modulePath && request === '../core/smb') return {}
    return originalLoad(request, parent, isMain)
  }

  try {
    const { setupIPC } = require(modulePath)
    setupIPC({})

    await handlers.get('update-settings')({}, { theme: 'dark' })
    assert.equal(mockNativeTheme.themeSource, 'dark')

    await handlers.get('update-settings')({}, { theme: 'invalid-theme' })
    assert.equal(mockNativeTheme.themeSource, 'dark')

    await handlers.get('update-settings')({}, { theme: 'light' })
    assert.equal(mockNativeTheme.themeSource, 'light')
  } finally {
    Module._load = originalLoad
  }
})
