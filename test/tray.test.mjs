import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import Module from 'node:module'

const require = createRequire(import.meta.url)

function loadTrayWithElectronMock(electronMock) {
  const modulePath = require.resolve('../out-test/main/tray.js')
  const originalLoad = Module._load

  delete require.cache[modulePath]
  Module._load = (request, parent, isMain) => {
    if (request === 'electron') return electronMock
    return originalLoad(request, parent, isMain)
  }

  try {
    return require(modulePath)
  } finally {
    Module._load = originalLoad
  }
}

function createElectronMock() {
  const createdImages = []
  const trayImages = []
  const contextMenus = []

  class MockTray {
    constructor(image) {
      trayImages.push(image)
    }

    on() {}

    setToolTip() {}

    setContextMenu(menu) {
      contextMenus.push(menu)
    }

    setImage(image) {
      trayImages.push(image)
    }
  }

  return {
    createdImages,
    trayImages,
    contextMenus,
    electron: {
      app: {
        isPackaged: false,
        quit() {}
      },
      Menu: {
        buildFromTemplate: (template) => template
      },
      nativeImage: {
        createEmpty: () => ({
          empty: true,
          isEmpty: () => true,
          resize() {
            return this
          },
          setTemplateImage() {}
        }),
        createFromPath: (path) => {
          const image = {
            path,
            template: false,
            isEmpty: () => false,
            resize() {
              return this
            },
            setTemplateImage(value) {
              this.template = value
            }
          }
          createdImages.push(image)
          return image
        }
      },
      Tray: MockTray
    }
  }
}

test('uses macOS template images for tray creation and status updates', () => {
  const mock = createElectronMock()
  const { setupTray, updateTrayIcon } = loadTrayWithElectronMock(mock.electron)

  setupTray({
    show() {},
    focus() {},
    webContents: {
      send() {}
    }
  }, {
    getAllStatuses: () => [],
    refreshAllStatuses: async () => [],
    onStatusesChanged: () => () => undefined
  })
  updateTrayIcon('error')

  assert.equal(mock.trayImages.length, 2)
  assert.equal(mock.trayImages[0].template, true)
  assert.equal(mock.trayImages[1].template, true)
})

test('derives the tray icon from live mount statuses', () => {
  const mock = createElectronMock()
  const listeners = []
  const statusSource = {
    getAllStatuses: () => [{ configId: 'photos', status: 'disconnected' }],
    refreshAllStatuses: async () => [],
    onStatusesChanged: (listener) => {
      listeners.push(listener)
      return () => undefined
    }
  }
  const { setupTray } = loadTrayWithElectronMock(mock.electron)

  setupTray({
    show() {},
    focus() {},
    webContents: { send() {} }
  }, statusSource)

  assert.match(mock.trayImages[0].path, /trayDisconnected\.png$/)
  assert.equal(listeners.length, 1)
  listeners[0]([{ configId: 'photos', status: 'error' }])
  assert.match(mock.trayImages.at(-1).path, /trayError\.png$/)
})

test('refreshes native mount statuses before notifying the renderer', async () => {
  const mock = createElectronMock()
  const events = []
  let refreshCalls = 0
  const { setupTray } = loadTrayWithElectronMock(mock.electron)

  setupTray({
    show() {},
    focus() {},
    webContents: {
      send(event) {
        events.push(event)
      }
    }
  }, {
    getAllStatuses: () => [],
    refreshAllStatuses: async () => {
      refreshCalls += 1
      return []
    },
    onStatusesChanged: () => () => undefined
  })

  const refreshItem = mock.contextMenus[0].find(item => item.label === 'Refresh All Mounts')
  await refreshItem.click()

  assert.equal(refreshCalls, 1)
  assert.deepEqual(events, ['refresh-all-mounts'])
})

function createTrayMount(id, name, overrides = {}) {
  return {
    id,
    name,
    server: 'nas.local',
    shareName: name,
    username: 'admin',
    mountPath: `/Volumes/${name}`,
    autoMount: false,
    autoRetry: false,
    retryInterval: 30,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

test('builds a localized share menu that opens or mounts per live status', async () => {
  const mock = createElectronMock()
  const openedPaths = []
  const mountedIds = []
  const mounts = [
    createTrayMount('photos', '照片'),
    createTrayMount('backup', '备份'),
    createTrayMount('video', '视频')
  ]
  const { setupTray } = loadTrayWithElectronMock(mock.electron)

  setupTray({
    show() {},
    focus() {},
    webContents: { send() {} }
  }, {
    getAllStatuses: () => [
      { configId: 'photos', status: 'mounted', lastChecked: 1, retryCount: 0 },
      { configId: 'backup', status: 'disconnected', lastChecked: 1, retryCount: 0 },
      { configId: 'video', status: 'pending', lastChecked: 1, retryCount: 0 }
    ],
    refreshAllStatuses: async () => [],
    onStatusesChanged: () => () => undefined
  }, {
    getMounts: () => mounts,
    getLanguage: () => 'zh',
    mountShare: async (configId) => {
      mountedIds.push(configId)
    },
    openPathInFinder: async (mountPath) => {
      openedPaths.push(mountPath)
    }
  })

  const menu = mock.contextMenus[0]
  const shareItems = menu.slice(0, 3)

  assert.deepEqual(shareItems.map(item => item.label), [
    '● 照片 — 打开 Finder',
    '○ 备份 — 挂载',
    '◐ 视频 — 挂载中'
  ])
  assert.deepEqual(shareItems.map(item => item.enabled), [true, true, false])
  assert.equal(menu[3].type, 'separator')
  assert.deepEqual(menu.slice(4).map(item => item.label), ['打开主窗口', '刷新所有共享', undefined, '退出'])

  await shareItems[0].click()
  await shareItems[1].click()

  assert.deepEqual(openedPaths, ['/Volumes/照片'])
  assert.deepEqual(mountedIds, ['backup'])
})

test('keeps the English share menu when no language is provided', () => {
  const mock = createElectronMock()
  const { setupTray } = loadTrayWithElectronMock(mock.electron)

  setupTray({
    show() {},
    focus() {},
    webContents: { send() {} }
  }, {
    getAllStatuses: () => [{ configId: 'photos', status: 'error', lastChecked: 1, retryCount: 1 }],
    refreshAllStatuses: async () => [],
    onStatusesChanged: () => () => undefined
  }, {
    getMounts: () => [createTrayMount('photos', 'Photos')]
  })

  const menu = mock.contextMenus[0]

  assert.equal(menu[0].label, '✕ Photos — Mount')
  assert.ok(menu.some(item => item.label === 'Open Settings'))
  assert.ok(menu.some(item => item.label === 'Quit'))
})
