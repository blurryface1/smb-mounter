// src/main/index.ts
import { app, BrowserWindow, nativeTheme, powerMonitor } from 'electron'
import { join } from 'path'
import { setupTray, refreshTrayMenu } from './tray'
import { setupIPC, verifyAndOpenSMBPathInFinder } from './ipc'
import { setupAutoLauncher } from './autoLauncher'
import { configureDocklessMenuBarMode } from './dockVisibility'
import { getMounts, getSettings, updateSettings } from '../core/configStore'
import { mountManager } from '../core/mountManager'
import { connectionMonitor } from '../core/connectionMonitor'
import {
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH
} from '../types'

const RESIZE_SAVE_DEBOUNCE_MS = 400

let mainWindow: BrowserWindow | null = null
let isQuitting = false
let resizeSaveTimer: NodeJS.Timeout | null = null

function syncNativeTheme(theme?: 'system' | 'light' | 'dark'): void {
  if (theme === 'system' || theme === 'light' || theme === 'dark') {
    nativeTheme.themeSource = theme
  }
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow()
    mountManager.setMainWindow(mainWindow)
  }

  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }

  mainWindow.show()
  mainWindow.focus()
}

function createMainWindow(): BrowserWindow {
  const settings = getSettings()
  syncNativeTheme(settings.theme)

  const savedBounds = settings.windowBounds
  const width = savedBounds?.width ?? DEFAULT_WINDOW_WIDTH
  const height = savedBounds?.height ?? DEFAULT_WINDOW_HEIGHT
  const isMac = process.platform === 'darwin'

  const win = new BrowserWindow({
    width,
    height,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    show: false,
    frame: true,
    titleBarStyle: 'hiddenInset',
    ...(isMac
      ? {
          vibrancy: 'under-window' as const,
          visualEffectState: 'active' as const,
          trafficLightPosition: { x: 22, y: 22 }
        }
      : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
    win.once('ready-to-show', () => {
      win.show()
      win.focus()
    })
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  win.on('resize', () => {
    if (win.isDestroyed()) return
    if (resizeSaveTimer) {
      clearTimeout(resizeSaveTimer)
    }
    resizeSaveTimer = setTimeout(() => {
      resizeSaveTimer = null
      if (win.isDestroyed()) return
      const [nextWidth, nextHeight] = win.getSize()
      updateSettings({ windowBounds: { width: nextWidth, height: nextHeight } })
    }, RESIZE_SAVE_DEBOUNCE_MS)
  })

  win.on('close', (e) => {
    if (isQuitting) return
    e.preventDefault()
    win.hide()
  })

  return win
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(async () => {
    configureDocklessMenuBarMode(app)

    mainWindow = createMainWindow()
    mountManager.setMainWindow(mainWindow)

    setupTray(mainWindow, mountManager, {
      showMainWindow,
      getMounts: () => getMounts(),
      getLanguage: () => getSettings().language,
      mountShare: (configId) => mountManager.mount(configId, {
        source: 'manual',
        openSystemAutomountInFinder: true
      }),
      openPathInFinder: (mountPath) => verifyAndOpenSMBPathInFinder(mountPath)
    })
    setupIPC(mainWindow, {
      onMenuStateChanged: refreshTrayMenu
    })
    setupAutoLauncher()

    powerMonitor.on('resume', () => {
      connectionMonitor.scheduleSystemResumeCheck()
    })

    await connectionMonitor.start()
  })

  app.on('activate', () => {
    showMainWindow()
  })
}

app.on('window-all-closed', () => {
  // Don't quit on window close - keep running in tray
})

app.on('before-quit', () => {
  isQuitting = true
  if (resizeSaveTimer) {
    clearTimeout(resizeSaveTimer)
    resizeSaveTimer = null
    if (mainWindow && !mainWindow.isDestroyed()) {
      const [width, height] = mainWindow.getSize()
      updateSettings({ windowBounds: { width, height } })
    }
  }
  connectionMonitor.stop()
  mountManager.clearMainWindow()
})

export { mainWindow }
