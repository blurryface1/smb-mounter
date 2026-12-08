// src/core/configStore.ts
import { app } from 'electron'
import { isAbsolute, join } from 'path'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs'
import {
  AppConfig,
  AppLanguage,
  AppSettings,
  DEFAULT_SETTINGS,
  MAX_WINDOW_HEIGHT,
  MAX_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  RendererAppConfig,
  RendererMountConfig,
  StoredMountConfig,
  WindowBounds
} from '../types'
import { encrypt, decrypt } from './crypto'
import { getMountIdentityKey } from './mountIdentity'
import { normalizeMountPath } from './mountPath'

const CONFIG_DIR = join(app.getPath('home'), '.smb-mounter')
const CONFIG_FILE = join(CONFIG_DIR, 'config.json')
const CORRUPT_BACKUP_FILE = join(CONFIG_DIR, 'config.json.corrupt')
const CONFIG_DIR_MODE = 0o700
const CONFIG_FILE_MODE = 0o600
const MIN_RETRY_INTERVAL = 5
const MAX_RETRY_INTERVAL = 300
const MIN_CHECK_INTERVAL = 5
const MAX_CHECK_INTERVAL = 300

type MountWriteInput = Partial<StoredMountConfig> & { password?: string }

function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${fieldName} is required`)
  }

  return value.trim()
}

function requireServer(value: unknown): string {
  const server = requireNonEmptyString(value, 'Server')
  if (server.includes('/') || server.includes('\\') || /\s/.test(server)) {
    throw new Error('Server must be a hostname or IP address')
  }

  return server
}

function requireShareName(value: unknown): string {
  const shareName = requireNonEmptyString(value, 'Share name')
  if (shareName.includes('/') || shareName.includes('\\')) {
    throw new Error('Share name must not contain path separators')
  }

  return shareName
}

function requireMountPath(value: unknown): string {
  const mountPath = normalizeMountPath(requireNonEmptyString(value, 'Mount path'))
  if (!isAbsolute(mountPath) || mountPath === '/') {
    throw new Error('Mount path must be an absolute path below a mount directory')
  }

  return mountPath
}

function optionalNonEmptyString(value: unknown, fieldName: string): string | undefined {
  if (typeof value === 'undefined') return undefined
  return requireNonEmptyString(value, fieldName)
}

function optionalServer(value: unknown): string | undefined {
  if (typeof value === 'undefined') return undefined
  return requireServer(value)
}

function optionalShareName(value: unknown): string | undefined {
  if (typeof value === 'undefined') return undefined
  return requireShareName(value)
}

function optionalMountPath(value: unknown): string | undefined {
  if (typeof value === 'undefined') return undefined
  return requireMountPath(value)
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function normalizeBoundedInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback
  }

  return Math.min(Math.max(Math.round(value), min), max)
}

function normalizeLanguage(value: unknown): AppLanguage | undefined {
  return value === 'zh' || value === 'en' ? value : undefined
}

function normalizeWindowBounds(value: unknown): WindowBounds | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined
  }
  const { width, height } = value as { width?: unknown; height?: unknown }
  if (typeof width !== 'number' || !Number.isFinite(width) || typeof height !== 'number' || !Number.isFinite(height)) {
    return undefined
  }
  return {
    width: Math.min(Math.max(Math.round(width), MIN_WINDOW_WIDTH), MAX_WINDOW_WIDTH),
    height: Math.min(Math.max(Math.round(height), MIN_WINDOW_HEIGHT), MAX_WINDOW_HEIGHT)
  }
}

function normalizeComparablePath(mountPath: string): string {
  return normalizeMountPath(mountPath).replace(/\/+$/, '').toLowerCase()
}

function assertUniqueMount(
  mounts: StoredMountConfig[],
  candidate: { server: string; shareName: string; username: string; mountPath: string },
  excludeId?: string
): void {
  const candidateIdentity = getMountIdentityKey(candidate)
  const candidatePath = normalizeComparablePath(candidate.mountPath)

  for (const existing of mounts) {
    if (excludeId && existing.id === excludeId) {
      continue
    }

    if (getMountIdentityKey(existing) === candidateIdentity) {
      throw new Error(`A share configuration for ${candidate.server}/${candidate.shareName} (${candidate.username}) already exists`)
    }

    if (normalizeComparablePath(existing.mountPath) === candidatePath) {
      throw new Error(`Mount path ${candidate.mountPath} is already used by "${existing.name}"`)
    }
  }
}

function normalizeMountForAdd(mount: MountWriteInput): Omit<StoredMountConfig, 'id' | 'createdAt' | 'updatedAt'> & { password?: string } {
  return {
    name: requireNonEmptyString(mount.name, 'Mount name'),
    server: requireServer(mount.server),
    shareName: requireShareName(mount.shareName),
    username: requireNonEmptyString(mount.username, 'Username'),
    mountPath: requireMountPath(mount.mountPath),
    autoMount: normalizeBoolean(mount.autoMount, false),
    autoRetry: normalizeBoolean(mount.autoRetry, false),
    retryInterval: normalizeBoundedInt(mount.retryInterval, MIN_RETRY_INTERVAL, MAX_RETRY_INTERVAL, 30),
    password: typeof mount.password === 'string' ? mount.password : undefined
  }
}

function normalizeMountUpdates(updates: MountWriteInput, existing: StoredMountConfig): Partial<StoredMountConfig> & { password?: string } {
  return {
    name: optionalNonEmptyString(updates.name, 'Mount name') ?? existing.name,
    server: optionalServer(updates.server) ?? existing.server,
    shareName: optionalShareName(updates.shareName) ?? existing.shareName,
    username: optionalNonEmptyString(updates.username, 'Username') ?? existing.username,
    mountPath: optionalMountPath(updates.mountPath) ?? existing.mountPath,
    autoMount: normalizeBoolean(updates.autoMount, existing.autoMount),
    autoRetry: normalizeBoolean(updates.autoRetry, existing.autoRetry),
    retryInterval: normalizeBoundedInt(updates.retryInterval, MIN_RETRY_INTERVAL, MAX_RETRY_INTERVAL, existing.retryInterval),
    password: typeof updates.password === 'string' ? updates.password : undefined
  }
}

function sanitizeSettings(raw: Partial<AppSettings> | undefined, base: AppSettings): AppSettings {
  const merged = { ...base, ...(raw ?? {}) }
  const normalizedPath = typeof merged.defaultMountPath === 'string' && merged.defaultMountPath.trim()
    ? normalizeMountPath(merged.defaultMountPath)
    : base.defaultMountPath
  const defaultMountPath = isAbsolute(normalizedPath) && normalizedPath !== '/'
    ? normalizedPath
    : base.defaultMountPath
  const theme = merged.theme === 'light' || merged.theme === 'dark' || merged.theme === 'system'
    ? merged.theme
    : base.theme

  const next: AppSettings = {
    launchAtLogin: normalizeBoolean(merged.launchAtLogin, base.launchAtLogin),
    showNotifications: normalizeBoolean(merged.showNotifications, base.showNotifications),
    defaultMountPath,
    checkInterval: normalizeBoundedInt(merged.checkInterval, MIN_CHECK_INTERVAL, MAX_CHECK_INTERVAL, base.checkInterval),
    diagnosticMode: normalizeBoolean(merged.diagnosticMode, base.diagnosticMode),
    theme
  }

  const language = normalizeLanguage(merged.language)
  if (language) {
    next.language = language
  }

  const windowBounds = normalizeWindowBounds(merged.windowBounds)
  if (windowBounds) {
    next.windowBounds = windowBounds
  }

  return next
}

function ensureConfigDir(): void {
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true, mode: CONFIG_DIR_MODE })
  }
  chmodSync(CONFIG_DIR, CONFIG_DIR_MODE)
}

function backupCorruptConfigFile(): void {
  try {
    if (existsSync(CONFIG_FILE)) {
      const backupTarget = existsSync(CORRUPT_BACKUP_FILE)
        ? `${CORRUPT_BACKUP_FILE}.${Date.now()}`
        : CORRUPT_BACKUP_FILE
      copyFileSync(CONFIG_FILE, backupTarget)
      chmodSync(backupTarget, CONFIG_FILE_MODE)
    }
  } catch {
    // Ignore backup errors when recovery itself fails
  }
}

function loadRawConfig(): AppConfig {
  ensureConfigDir()

  if (!existsSync(CONFIG_FILE)) {
    return { mounts: [], settings: { ...DEFAULT_SETTINGS } }
  }

  try {
    const data = readFileSync(CONFIG_FILE, 'utf-8')
    const parsed = JSON.parse(data) as Partial<AppConfig>

    const mounts = Array.isArray(parsed.mounts)
      ? parsed.mounts.map(mount => ({
          ...mount,
          mountPath: typeof mount.mountPath === 'string'
            ? normalizeMountPath(mount.mountPath)
            : mount.mountPath
        }))
      : []

    return {
      mounts,
      settings: sanitizeSettings(parsed.settings, DEFAULT_SETTINGS)
    }
  } catch (error) {
    console.error('Failed to parse config file, backing up corrupt file:', error)
    backupCorruptConfigFile()
    return { mounts: [], settings: { ...DEFAULT_SETTINGS } }
  }
}

export function toRendererMountConfig(mount: StoredMountConfig): RendererMountConfig {
  const { encryptedPassword, ...publicFields } = mount
  return {
    ...publicFields,
    hasPassword: Boolean(encryptedPassword)
  }
}

export function toRendererAppConfig(config: AppConfig): RendererAppConfig {
  return {
    mounts: config.mounts.map(toRendererMountConfig),
    settings: config.settings
  }
}

export function loadConfig(): AppConfig {
  return loadRawConfig()
}

export function saveConfig(config: AppConfig): void {
  ensureConfigDir()
  const tempFile = join(CONFIG_DIR, `.config.json.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`)
  try {
    writeFileSync(tempFile, JSON.stringify(config, null, 2), {
      encoding: 'utf8',
      mode: CONFIG_FILE_MODE
    })
    chmodSync(tempFile, CONFIG_FILE_MODE)
    renameSync(tempFile, CONFIG_FILE)
    chmodSync(CONFIG_FILE, CONFIG_FILE_MODE)
  } catch (error) {
    try {
      if (existsSync(tempFile)) {
        rmSync(tempFile, { force: true })
      }
    } catch {
      // Ignore cleanup failure
    }
    console.error('Failed to save config:', error)
    throw new Error('Failed to save configuration file')
  }
}

export function getMounts(): StoredMountConfig[] {
  return loadConfig().mounts
}

export function getMountById(id: string): StoredMountConfig | undefined {
  return getMounts().find(m => m.id === id)
}

export function addMount(mount: Omit<StoredMountConfig, 'id' | 'createdAt' | 'updatedAt'> & { password?: string }): StoredMountConfig {
  const config = loadRawConfig()

  const { password, ...mountWithoutPassword } = normalizeMountForAdd(mount)
  assertUniqueMount(config.mounts, mountWithoutPassword)

  const now = Date.now()
  const newMount: StoredMountConfig = {
    ...mountWithoutPassword,
    id: `mount-${now}-${Math.random().toString(36).substring(2, 11)}`,
    createdAt: now,
    updatedAt: now,
    encryptedPassword: password ? encrypt(password) : undefined
  }

  config.mounts.push(newMount)
  saveConfig(config)

  return newMount
}

export function updateMount(id: string, updates: Partial<StoredMountConfig> & { password?: string }): StoredMountConfig | null {
  const config = loadRawConfig()
  const index = config.mounts.findIndex(m => m.id === id)

  if (index === -1) return null

  const existing = config.mounts[index]
  const { password, ...updatesWithoutPassword } = normalizeMountUpdates(updates, existing)

  const updated: StoredMountConfig = {
    ...existing,
    ...updatesWithoutPassword,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
    encryptedPassword: password
      ? encrypt(password)
      : existing.encryptedPassword
  }

  assertUniqueMount(config.mounts, updated, existing.id)

  config.mounts[index] = updated
  saveConfig(config)

  return updated
}

export function deleteMount(id: string): boolean {
  const config = loadRawConfig()
  const index = config.mounts.findIndex(m => m.id === id)

  if (index === -1) return false

  config.mounts.splice(index, 1)
  saveConfig(config)
  return true
}

export function getDecryptedPassword(mount: StoredMountConfig): string | null {
  if (!mount.encryptedPassword) return null

  try {
    return decrypt(mount.encryptedPassword)
  } catch {
    return null
  }
}

export function getSettings(): AppSettings {
  return sanitizeSettings(loadConfig().settings, DEFAULT_SETTINGS)
}

export function updateSettings(updates: Partial<AppSettings>): AppSettings {
  const config = loadRawConfig()
  config.settings = sanitizeSettings(updates, config.settings)
  saveConfig(config)
  return config.settings
}
