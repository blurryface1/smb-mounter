// src/main/tray.ts
import { Tray, Menu, BrowserWindow, nativeImage, app } from 'electron'
import type { MenuItemConstructorOptions, NativeImage } from 'electron'
import { join } from 'path'
import type { AppLanguage, MountConfig, MountStatus } from '../types'

let tray: Tray | null = null
let activeWindow: BrowserWindow | null = null
let activeStatusSource: TrayStatusSource | null = null
let activeOptions: TrayOptions = {}
const TRAY_ICON_SIZE = 18

export interface TrayStatusSource {
  getAllStatuses: () => MountStatus[]
  refreshAllStatuses: () => Promise<MountStatus[]>
  onStatusesChanged: (listener: (statuses: MountStatus[]) => void) => () => void
}

export interface TrayOptions {
  showMainWindow?: () => void
  getMounts?: () => MountConfig[]
  getLanguage?: () => AppLanguage | undefined
  mountShare?: (configId: string) => Promise<unknown>
  openPathInFinder?: (mountPath: string) => Promise<unknown>
}

interface TrayLabels {
  openSettings: string
  refreshAll: string
  quit: string
  openInFinderAction: string
  mountAction: string
  connectingLabel: string
}

function getTrayLabels(language?: AppLanguage): TrayLabels {
  if (language === 'zh') {
    return {
      openSettings: '打开主窗口',
      refreshAll: '刷新所有共享',
      quit: '退出',
      openInFinderAction: '打开 Finder',
      mountAction: '挂载',
      connectingLabel: '挂载中'
    }
  }

  return {
    openSettings: 'Open Settings',
    refreshAll: 'Refresh All Mounts',
    quit: 'Quit',
    openInFinderAction: 'Open Finder',
    mountAction: 'Mount',
    connectingLabel: 'Connecting'
  }
}

function getAssetPath(filename: string): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'assets', filename)
  }
  return join(__dirname, '../../assets', filename)
}

function createTrayImage(filename: string): NativeImage {
  const icon = nativeImage.createFromPath(getAssetPath(filename))

  if (icon.isEmpty()) {
    return nativeImage.createEmpty()
  }

  const resizedIcon = icon.resize({ width: TRAY_ICON_SIZE, height: TRAY_ICON_SIZE })
  resizedIcon.setTemplateImage(true)
  return resizedIcon
}

function getTrayStatus(statuses: MountStatus[]): 'connected' | 'disconnected' | 'error' {
  if (statuses.some(status => status.status === 'error')) return 'error'
  if (statuses.length > 0 && statuses.every(status => status.status === 'mounted')) return 'connected'
  return 'disconnected'
}

function getTrayIconFilename(status: 'connected' | 'disconnected' | 'error'): string {
  return {
    connected: 'trayConnected.png',
    disconnected: 'trayDisconnected.png',
    error: 'trayError.png'
  }[status]
}

function showWindowSafely(mainWindow: BrowserWindow, options: TrayOptions): void {
  if (options.showMainWindow) {
    options.showMainWindow()
    return
  }

  if (typeof mainWindow.isDestroyed === 'function' && mainWindow.isDestroyed()) {
    return
  }

  mainWindow.show()
  mainWindow.focus()
}

function buildShareMenuItems(
  statusSource: TrayStatusSource,
  options: TrayOptions,
  labels: TrayLabels
): MenuItemConstructorOptions[] {
  const mounts = options.getMounts?.() ?? []
  if (mounts.length === 0) {
    return []
  }

  const statusById = new Map(statusSource.getAllStatuses().map(status => [status.configId, status.status]))

  const items: MenuItemConstructorOptions[] = mounts.map(mount => {
    const status = statusById.get(mount.id) ?? 'disconnected'
    const indicator = status === 'mounted' ? '●' : status === 'error' ? '✕' : status === 'pending' ? '◐' : '○'
    const actionText = status === 'mounted'
      ? labels.openInFinderAction
      : status === 'pending'
        ? labels.connectingLabel
        : labels.mountAction

    return {
      label: `${indicator} ${mount.name} — ${actionText}`,
      enabled: status !== 'pending',
      click: async () => {
        if (status === 'mounted') {
          await options.openPathInFinder?.(mount.mountPath)
        } else {
          await options.mountShare?.(mount.id)
        }
      }
    }
  })

  return [...items, { type: 'separator' }]
}

export function setupTray(
  mainWindow: BrowserWindow,
  statusSource: TrayStatusSource,
  options: TrayOptions = {}
): void {
  activeWindow = mainWindow
  activeStatusSource = statusSource
  activeOptions = options

  const initialStatus = getTrayStatus(statusSource.getAllStatuses())
  tray = new Tray(createTrayImage(getTrayIconFilename(initialStatus)))
  statusSource.onStatusesChanged(statuses => {
    updateTrayIcon(getTrayStatus(statuses))
    if (options.getMounts) {
      refreshTrayMenu()
    }
  })

  updateTrayMenu(mainWindow, statusSource, options)

  tray.on('click', () => {
    showWindowSafely(mainWindow, options)
  })
}

export function refreshTrayMenu(): void {
  if (!tray || !activeWindow || !activeStatusSource) {
    return
  }
  updateTrayMenu(activeWindow, activeStatusSource, activeOptions)
}

export function updateTrayMenu(
  mainWindow: BrowserWindow,
  statusSource: TrayStatusSource,
  options: TrayOptions = activeOptions
): void {
  if (!tray) return

  const labels = getTrayLabels(options.getLanguage?.())
  const shareItems = buildShareMenuItems(statusSource, options, labels)

  const contextMenu = Menu.buildFromTemplate([
    ...shareItems,
    {
      label: labels.openSettings,
      click: () => {
        showWindowSafely(mainWindow, options)
      }
    },
    {
      label: labels.refreshAll,
      click: async () => {
        await statusSource.refreshAllStatuses()
        if (typeof mainWindow.isDestroyed !== 'function' || !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('refresh-all-mounts')
        }
      }
    },
    { type: 'separator' },
    {
      label: labels.quit,
      click: () => {
        app.quit()
      }
    }
  ])

  tray.setToolTip('SMB Mounter')
  tray.setContextMenu(contextMenu)
}

export function updateTrayIcon(status: 'connected' | 'disconnected' | 'error'): void {
  if (!tray) return
  tray.setImage(createTrayImage(getTrayIconFilename(status)))
}
