import type {
  AppSettings,
  DetectedMount,
  DetectedMountsResult,
  DiscoveredSMBServer,
  DiscoveredSMBShare,
  MountOperationResult,
  MountStatus,
  MountWritePayload,
  RendererAppConfig,
  RendererMountConfig,
  SMBShareListInput,
  TestConnectionInput,
  TestConnectionResult
} from '../../types'

interface MountStatusChangedEvent {
  configId: string
  status: MountStatus
}

declare global {
  interface Window {
    api: {
      getConfig: () => Promise<RendererAppConfig>
      getMounts: () => Promise<RendererMountConfig[]>
      addMount: (mount: MountWritePayload) => Promise<RendererMountConfig>
      updateMount: (id: string, updates: Partial<MountWritePayload>) => Promise<RendererMountConfig | null>
      deleteMount: (id: string) => Promise<boolean>
      getSettings: () => Promise<AppSettings>
      updateSettings: (updates: Partial<AppSettings>) => Promise<AppSettings>
      discoverSMBServers: () => Promise<DiscoveredSMBServer[]>
      listSMBShares: (input: SMBShareListInput) => Promise<DiscoveredSMBShare[]>
      testSMBConnection: (input: TestConnectionInput) => Promise<TestConnectionResult>
      mount: (id: string) => Promise<MountOperationResult>
      unmount: (id: string) => Promise<MountOperationResult>
      retryMount: (id: string) => Promise<MountOperationResult>
      getMountStatus: (id: string) => Promise<MountStatus | undefined>
      getAllStatuses: () => Promise<MountStatus[]>
      refreshStatus: (id: string) => Promise<MountStatus | null>
      refreshAllStatuses: () => Promise<MountStatus[]>
      detectSystemMounts: () => Promise<DetectedMountsResult>
      selectDirectory: (initialPath?: string) => Promise<string | null>
      resolveSystemMountForPath: (selectedPath: string) => Promise<DetectedMount | null>
      openPathInFinder: (mountPath: string) => Promise<MountOperationResult>
      openDiagnosticLogFile: () => Promise<MountOperationResult>
      openLocalNetworkSettings: () => Promise<MountOperationResult>
      onMountStatusChanged: (callback: (data: MountStatusChangedEvent) => void) => () => void
      onRefreshAllMounts: (callback: () => void) => () => void
    }
  }
}

export {}
