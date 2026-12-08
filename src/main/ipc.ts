// src/main/ipc.ts
import { BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { isAbsolute, normalize } from 'path'
import { mountManager } from '../core/mountManager'
import { connectionMonitor } from '../core/connectionMonitor'
import { discoverSMBServers, listSMBShares } from '../core/shareDiscovery'
import {
  loadConfig,
  getMounts,
  getMountById,
  getDecryptedPassword,
  addMount,
  updateMount,
  deleteMount,
  getSettings,
  updateSettings,
  toRendererMountConfig,
  toRendererAppConfig
} from '../core/configStore'
import { detectSystemSMBMountsAsync } from '../core/detectMounts'
import { findMountForSelectedPath } from '../core/systemMountMatcher'
import { setLaunchAtLogin } from './autoLauncher'
import { diagnosticLog, openDiagnosticLogFile } from '../core/diagnosticLogger'
import { ensureMountDirectory, normalizeMountPath } from '../core/mountPath'
import { probeSMBServer, redactSensitiveText } from '../core/mountDiagnostics'
import { probeMountedSMBShares } from '../core/smb'
import {
  DEFAULT_MOUNT_PATH,
  DetectedMountsResult,
  RendererAppConfig,
  RendererMountConfig,
  StoredMountConfig,
  TestConnectionResult
} from '../types'

const LOCAL_NETWORK_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork'

export interface SetupIPCOptions {
  onMenuStateChanged?: () => void
}

function normalizeCheckInterval(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null
  }

  return Math.min(Math.max(Math.round(value), 5), 300)
}

function normalizeDefaultMountPath(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const mountPath = normalizeMountPath(value)
  if (!isAbsolute(mountPath) || mountPath === '/') {
    return null
  }

  return mountPath
}

function tryEnsureMountDirectory(mountPath: string | null): string | null {
  if (!mountPath) {
    return null
  }

  try {
    return ensureMountDirectory(mountPath)
  } catch {
    return null
  }
}

function getDirectoryPickerPath(initialPath: unknown): string {
  const requestedPath = normalizeDefaultMountPath(initialPath)
  const requestedDirectory = tryEnsureMountDirectory(requestedPath)
  if (requestedDirectory) {
    return requestedDirectory
  }

  const configuredPath = normalizeDefaultMountPath(getSettings().defaultMountPath)
  const configuredDirectory = requestedPath === configuredPath
    ? null
    : tryEnsureMountDirectory(configuredPath)
  return configuredDirectory ?? ensureMountDirectory(DEFAULT_MOUNT_PATH)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeAbsolutePath(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null
  }

  const normalizedPath = normalize(value.trim())
  return isAbsolute(normalizedPath) ? normalizedPath : null
}

function removeTrailingSlash(path: string): string {
  return path === '/' ? path : path.replace(/\/+$/, '')
}

function isPathInsideMountPath(mountPath: string, candidatePath: string): boolean {
  const normalizedMountPath = normalizeAbsolutePath(mountPath)
  if (!normalizedMountPath || normalizedMountPath === '/') {
    return false
  }

  const mountRoot = removeTrailingSlash(normalizedMountPath)
  const candidate = removeTrailingSlash(candidatePath)
  return candidate === mountRoot || candidate.startsWith(`${mountRoot}/`)
}

function sanitizeMountForRenderer(mount: StoredMountConfig): RendererMountConfig {
  if (typeof toRendererMountConfig === 'function') {
    return toRendererMountConfig(mount)
  }
  const { encryptedPassword, ...rest } = mount
  return { ...rest, hasPassword: Boolean(encryptedPassword) }
}

function sanitizeConfigForRenderer(config: ReturnType<typeof loadConfig>): RendererAppConfig {
  if (typeof toRendererAppConfig === 'function') {
    return toRendererAppConfig(config)
  }
  return {
    mounts: config.mounts.map(sanitizeMountForRenderer),
    settings: config.settings
  }
}

export async function verifyAndOpenSMBPathInFinder(mountPath: unknown): Promise<{ success: boolean; error?: string }> {
  const normalizedPath = normalizeAbsolutePath(mountPath)
  if (!normalizedPath) {
    return { success: false, error: 'Mount path is required' }
  }

  const probe = await probeMountedSMBShares()
  if (!probe.ok) {
    return { success: false, error: 'Unable to verify active SMB mounts' }
  }

  const isActiveMountPath = probe.shares.some(share => isPathInsideMountPath(share.mountPath, normalizedPath))
  if (!isActiveMountPath) {
    return { success: false, error: 'Share is not currently mounted' }
  }

  const error = await shell.openPath(normalizedPath)
  return error ? { success: false, error } : { success: true }
}

async function handleTestSMBConnection(input: unknown): Promise<TestConnectionResult> {
  const startedAt = Date.now()
  if (!isRecord(input) || typeof input.server !== 'string' || !input.server.trim()) {
    return {
      success: false,
      stage: 'network',
      networkReachable: false,
      durationMs: Date.now() - startedAt,
      error: 'Server is required'
    }
  }

  const server = input.server.trim()
  const shareName = typeof input.shareName === 'string' ? input.shareName.trim() : ''
  const username = typeof input.username === 'string' ? input.username.trim() : ''
  let password = typeof input.password === 'string' ? input.password : ''

  if (!password && typeof input.configId === 'string' && input.configId.trim()) {
    const existing = getMountById(input.configId.trim())
    if (existing) {
      password = getDecryptedPassword(existing) ?? ''
    }
  }

  const probe = await probeSMBServer(server)
  if (!probe.reachable) {
    return {
      success: false,
      stage: 'network',
      networkReachable: false,
      durationMs: Date.now() - startedAt,
      error: probe.error ?? 'Unable to reach SMB server on port 445'
    }
  }

  if (!username || !password) {
    return {
      success: true,
      stage: 'complete',
      networkReachable: true,
      durationMs: Date.now() - startedAt
    }
  }

  try {
    const shares = await listSMBShares({
      server,
      username,
      password,
      includeHidden: true
    })
    const shareFound = shareName
      ? shares.some(share => share.shareName.toLowerCase() === shareName.toLowerCase())
      : true

    if (shareName && !shareFound) {
      return {
        success: false,
        stage: 'shares',
        networkReachable: true,
        shareFound: false,
        durationMs: Date.now() - startedAt,
        error: `Share "${shareName}" was not found on ${server}`
      }
    }

    return {
      success: true,
      stage: 'complete',
      networkReachable: true,
      shareFound,
      durationMs: Date.now() - startedAt
    }
  } catch (error: any) {
    const message = error?.message ? redactSensitiveText(String(error.message), password) : 'Failed to authenticate with SMB server'
    return {
      success: false,
      stage: 'shares',
      networkReachable: true,
      durationMs: Date.now() - startedAt,
      error: message
    }
  }
}

export function setupIPC(mainWindow: BrowserWindow, options: SetupIPCOptions = {}): void {
  const notifyMenuStateChanged = () => {
    options.onMenuStateChanged?.()
  }

  // Config operations (sanitized for renderer)
  ipcMain.handle('get-config', () => sanitizeConfigForRenderer(loadConfig()))
  ipcMain.handle('get-mounts', () => getMounts().map(sanitizeMountForRenderer))
  ipcMain.handle('add-mount', (_, mount) => {
    const added = addMount(mount)
    notifyMenuStateChanged()
    return sanitizeMountForRenderer(added)
  })
  ipcMain.handle('update-mount', (_, id, updates) => {
    const previous = typeof getMountById === 'function' ? getMountById(id) : undefined
    const updated = updateMount(id, updates)
    if (updated) {
      const passwordChanged = isRecord(updates) && typeof updates.password === 'string' && updates.password.length > 0
      const connectionChanged = !previous
        || previous.server !== updated.server
        || previous.shareName !== updated.shareName
        || previous.username !== updated.username
        || previous.mountPath !== updated.mountPath
        || passwordChanged
      if (connectionChanged) {
        mountManager.resetStatus?.(id)
      }
      notifyMenuStateChanged()
      return sanitizeMountForRenderer(updated)
    }
    return null
  })
  ipcMain.handle('delete-mount', (_, id) => {
    const deleted = deleteMount(id)
    if (deleted) {
      mountManager.removeStatus?.(id)
      notifyMenuStateChanged()
    }
    return deleted
  })
  ipcMain.handle('get-settings', () => getSettings())
  ipcMain.handle('update-settings', async (_, updates) => {
    const safeUpdates = isRecord(updates) ? updates : {}
    const { launchAtLogin, checkInterval, ...otherUpdates } = safeUpdates
    const previousSettings = getSettings()
    const sanitizedUpdates = { ...otherUpdates }

    if (typeof sanitizedUpdates.defaultMountPath !== 'undefined') {
      const normalizedDefaultMountPath = normalizeDefaultMountPath(sanitizedUpdates.defaultMountPath)
      if (normalizedDefaultMountPath) {
        sanitizedUpdates.defaultMountPath = normalizedDefaultMountPath
      } else {
        delete sanitizedUpdates.defaultMountPath
      }
    }

    if (
      typeof sanitizedUpdates.theme !== 'undefined' &&
      sanitizedUpdates.theme !== 'system' &&
      sanitizedUpdates.theme !== 'light' &&
      sanitizedUpdates.theme !== 'dark'
    ) {
      delete sanitizedUpdates.theme
    }

    if (
      typeof sanitizedUpdates.language !== 'undefined' &&
      sanitizedUpdates.language !== 'zh' &&
      sanitizedUpdates.language !== 'en'
    ) {
      delete sanitizedUpdates.language
    }

    for (const booleanKey of ['showNotifications', 'diagnosticMode']) {
      if (typeof sanitizedUpdates[booleanKey] !== 'undefined' && typeof sanitizedUpdates[booleanKey] !== 'boolean') {
        delete sanitizedUpdates[booleanKey]
      }
    }

    if (typeof sanitizedUpdates.diagnosticMode === 'boolean' && !sanitizedUpdates.diagnosticMode) {
      await diagnosticLog('info', 'diagnosticMode.disabled')
    }

    if (Object.keys(sanitizedUpdates).length > 0) {
      updateSettings(sanitizedUpdates)
      if (sanitizedUpdates.diagnosticMode === true) {
        await diagnosticLog('info', 'diagnosticMode.enabled')
      }
    }

    if (typeof launchAtLogin === 'boolean') {
      await setLaunchAtLogin(launchAtLogin)
    }

    const normalizedCheckInterval = normalizeCheckInterval(checkInterval)
    if (normalizedCheckInterval !== null) {
      updateSettings({ checkInterval: normalizedCheckInterval })
      if (normalizedCheckInterval !== previousSettings.checkInterval) {
        await connectionMonitor.restart()
      }
    }

    const nextSettings = getSettings()
    if (
      nextSettings.theme !== previousSettings.theme &&
      nativeTheme &&
      typeof nativeTheme === 'object' &&
      (nextSettings.theme === 'system' || nextSettings.theme === 'light' || nextSettings.theme === 'dark')
    ) {
      nativeTheme.themeSource = nextSettings.theme
    }
    if (nextSettings.language !== previousSettings.language) {
      notifyMenuStateChanged()
    }

    return nextSettings
  })

  // Mount operations
  ipcMain.handle('mount', (_, configId) => mountManager.mount(configId, {
    source: 'manual',
    openSystemAutomountInFinder: true
  }))
  ipcMain.handle('unmount', (_, configId) => mountManager.unmount(configId))
  ipcMain.handle('retry-mount', (_, configId) => mountManager.retryMount(configId, {
    source: 'manual',
    openSystemAutomountInFinder: true
  }))
  ipcMain.handle('get-mount-status', (_, configId) => mountManager.getStatus(configId))
  ipcMain.handle('get-all-statuses', () => mountManager.getAllStatuses())

  ipcMain.handle('refresh-status', (_, configId) => {
    const mount = getMounts().find(m => m.id === configId)
    return mount ? mountManager.refreshStatus(mount) : null
  })

  ipcMain.handle('refresh-all-statuses', async () => {
    await mountManager.refreshAllStatuses()
    return mountManager.getAllStatuses()
  })

  // Connection monitor
  ipcMain.handle('check-and-remount', () => connectionMonitor.checkAndRemount())

  // Detect system mounts & discovery
  ipcMain.handle('detect-system-mounts', async (): Promise<DetectedMountsResult> => detectSystemSMBMountsAsync())
  ipcMain.handle('discover-smb-servers', async () => discoverSMBServers())
  ipcMain.handle('list-smb-shares', async (_, input) => {
    if (!isRecord(input)) {
      return []
    }

    const { server, username, password, includeHidden } = input
    if (
      typeof server !== 'string' ||
      typeof username !== 'string' ||
      typeof password !== 'string'
    ) {
      return []
    }

    return listSMBShares({
      server,
      username,
      password,
      includeHidden: includeHidden === true
    })
  })
  ipcMain.handle('test-smb-connection', async (_, input) => handleTestSMBConnection(input))

  ipcMain.handle('select-directory', async (_, initialPath: unknown) => {
    const defaultPath = getDirectoryPickerPath(initialPath)
    const result = await dialog.showOpenDialog(mainWindow, {
      defaultPath,
      properties: ['openDirectory', 'createDirectory']
    })

    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle('resolve-system-mount-for-path', async (_, selectedPath: string) => {
    if (typeof selectedPath !== 'string' || selectedPath.trim().length === 0) {
      return null
    }

    const detected = await detectSystemSMBMountsAsync()
    if (!detected.ok) {
      return null
    }

    return findMountForSelectedPath(detected.mounts, selectedPath)
  })

  ipcMain.handle('open-path-in-finder', async (_, mountPath: string) => {
    return verifyAndOpenSMBPathInFinder(mountPath)
  })

  ipcMain.handle('open-diagnostic-log-file', async () => {
    const result = await openDiagnosticLogFile()
    await diagnosticLog(result.success ? 'info' : 'error', 'diagnosticLog.open', {
      success: result.success,
      error: result.error
    })
    return result
  })

  ipcMain.handle('open-local-network-settings', async () => {
    try {
      await shell.openExternal(LOCAL_NETWORK_SETTINGS_URL)
      return { success: true }
    } catch {
      return { success: false, error: 'Unable to open Local Network settings' }
    }
  })
}
