// src/preload/index.ts
import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppSettings,
  MountStatus,
  MountWritePayload,
  SMBShareListInput,
  TestConnectionInput
} from '../types'

interface MountStatusChangedEvent {
  configId: string
  status: MountStatus
}

const api = {
  // Config
  getConfig: () => ipcRenderer.invoke('get-config'),
  getMounts: () => ipcRenderer.invoke('get-mounts'),
  addMount: (mount: MountWritePayload) => ipcRenderer.invoke('add-mount', mount),
  updateMount: (id: string, updates: Partial<MountWritePayload>) => ipcRenderer.invoke('update-mount', id, updates),
  deleteMount: (id: string) => ipcRenderer.invoke('delete-mount', id),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (updates: Partial<AppSettings>) => ipcRenderer.invoke('update-settings', updates),
  discoverSMBServers: () => ipcRenderer.invoke('discover-smb-servers'),
  listSMBShares: (input: SMBShareListInput) => ipcRenderer.invoke('list-smb-shares', input),
  testSMBConnection: (input: TestConnectionInput) => ipcRenderer.invoke('test-smb-connection', input),

  // Mount operations
  mount: (configId: string) => ipcRenderer.invoke('mount', configId),
  unmount: (configId: string) => ipcRenderer.invoke('unmount', configId),
  retryMount: (configId: string) => ipcRenderer.invoke('retry-mount', configId),
  getMountStatus: (configId: string) => ipcRenderer.invoke('get-mount-status', configId),
  getAllStatuses: () => ipcRenderer.invoke('get-all-statuses'),
  refreshStatus: (configId: string) => ipcRenderer.invoke('refresh-status', configId),
  refreshAllStatuses: () => ipcRenderer.invoke('refresh-all-statuses'),
  detectSystemMounts: () => ipcRenderer.invoke('detect-system-mounts'),
  selectDirectory: (initialPath?: string) => ipcRenderer.invoke('select-directory', initialPath),
  resolveSystemMountForPath: (selectedPath: string) => ipcRenderer.invoke('resolve-system-mount-for-path', selectedPath),
  openPathInFinder: (mountPath: string) => ipcRenderer.invoke('open-path-in-finder', mountPath),
  openDiagnosticLogFile: () => ipcRenderer.invoke('open-diagnostic-log-file'),
  openLocalNetworkSettings: () => ipcRenderer.invoke('open-local-network-settings'),

  // Events
  onMountStatusChanged: (callback: (data: MountStatusChangedEvent) => void) => {
    const listener = (_: Electron.IpcRendererEvent, data: MountStatusChangedEvent) => callback(data)
    ipcRenderer.on('mount-status-changed', listener)
    return () => ipcRenderer.removeListener('mount-status-changed', listener)
  },
  onRefreshAllMounts: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('refresh-all-mounts', listener)
    return () => ipcRenderer.removeListener('refresh-all-mounts', listener)
  }
}

contextBridge.exposeInMainWorld('api', api)
