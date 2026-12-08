// src/types/index.ts

export type AppLanguage = 'zh' | 'en'

export interface WindowBounds {
  width: number
  height: number
}

export interface MountConfig {
  id: string
  name: string
  server: string
  shareName: string
  username: string
  mountPath: string
  autoMount: boolean
  autoRetry: boolean
  retryInterval: number
  createdAt: number
  updatedAt: number
}

export interface StoredMountConfig extends MountConfig {
  encryptedPassword?: string
}

export interface RendererMountConfig extends MountConfig {
  hasPassword: boolean
}

export interface MountWritePayload {
  name: string
  server: string
  shareName: string
  username: string
  mountPath: string
  autoMount: boolean
  autoRetry: boolean
  retryInterval: number
  password?: string
}

export interface DetectedMount {
  server: string
  shareName: string
  username: string
  mountPath: string
}

export interface DetectedMountsResult {
  ok: boolean
  mounts: DetectedMount[]
  error?: string
}

export interface DiscoveredSMBServer {
  name: string
  serviceName: string
  host?: string
}

export interface DiscoveredSMBShare {
  shareName: string
  isHidden: boolean
  isAdministrative: boolean
}

export interface SMBShareListInput {
  server: string
  username: string
  password: string
  includeHidden?: boolean
}

export interface TestConnectionInput {
  server: string
  shareName?: string
  username?: string
  password?: string
  configId?: string
}

export interface TestConnectionResult {
  success: boolean
  stage: 'network' | 'shares' | 'complete'
  networkReachable: boolean
  shareFound?: boolean
  durationMs: number
  error?: string
}

export interface MountStatus {
  configId: string
  status: 'mounted' | 'disconnected' | 'error' | 'pending'
  lastChecked: number
  retryCount: number
  errorMessage?: string
  errorCategory?: MountErrorCategory
  retryable?: boolean
  diagnostics?: MountDiagnostics
}

export type MountErrorCategory =
  | 'network'
  | 'authentication'
  | 'share-not-found'
  | 'mount-directory'
  | 'timeout'
  | 'unknown'

export interface NetworkProbe {
  attempted: boolean
  reachable: boolean
  durationMs: number
  error?: string
}

export interface MountDiagnostics {
  attemptId: string
  stage: string
  durationMs: number
  exitCode?: number | null
  signal?: NodeJS.Signals | null
  networkProbe?: NetworkProbe
}

export interface MountOperationResult {
  success: boolean
  error?: string
  errorCategory?: MountErrorCategory
  retryable?: boolean
  diagnostics?: MountDiagnostics
  exitCode?: number | null
  signal?: NodeJS.Signals | null
}

export interface AppConfig {
  mounts: StoredMountConfig[]
  settings: AppSettings
}

export interface RendererAppConfig {
  mounts: RendererMountConfig[]
  settings: AppSettings
}

export interface AppSettings {
  launchAtLogin: boolean
  showNotifications: boolean
  defaultMountPath: string
  checkInterval: number
  diagnosticMode: boolean
  theme: 'system' | 'light' | 'dark'
  language?: AppLanguage
  windowBounds?: WindowBounds
}

export const DEFAULT_MOUNT_PATH = '/Users/Shared/SMB'

export const DEFAULT_WINDOW_WIDTH = 840
export const DEFAULT_WINDOW_HEIGHT = 560
export const MIN_WINDOW_WIDTH = 720
export const MIN_WINDOW_HEIGHT = 500
export const MAX_WINDOW_WIDTH = 2400
export const MAX_WINDOW_HEIGHT = 1800

export const DEFAULT_SETTINGS: AppSettings = {
  launchAtLogin: false,
  showNotifications: true,
  defaultMountPath: DEFAULT_MOUNT_PATH,
  checkInterval: 30,
  diagnosticMode: false,
  theme: 'system'
}
