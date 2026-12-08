// src/core/mountManager.ts
import { BrowserWindow, Notification } from 'electron'
import { MountDiagnostics, MountOperationResult, MountStatus, NetworkProbe, StoredMountConfig } from '../types'
import { getMountById, getMounts, getDecryptedPassword, getSettings } from './configStore'
import {
  mountSMB,
  unmountSMB,
  isMountActive,
  getMountedSMBShares,
  probeMountedSMBShares,
  MountedSMBSharesProbeResult,
  flushDNS,
  isSystemAutomountPath,
  triggerSystemAutomount
} from './smb'
import { diagnosticLog } from './diagnosticLogger'
import { isSameMountIdentity } from './mountIdentity'
import { classifyMountError, probeSMBServer } from './mountDiagnostics'

function getMountLogMetadata(mount: StoredMountConfig): Record<string, unknown> {
  return {
    mountId: mount.id,
    mountName: mount.name,
    server: mount.server,
    shareName: mount.shareName,
    username: mount.username,
    mountPath: mount.mountPath,
    autoMount: mount.autoMount,
    autoRetry: mount.autoRetry
  }
}

function getFinderSMBUrl(mount: StoredMountConfig): string {
  const username = mount.username.trim()
  const encodedUsername = username ? `${encodeURIComponent(username)}@` : ''
  return `smb://${encodedUsername}${mount.server}/${encodeURIComponent(mount.shareName)}`
}

interface MountOperationOptions {
  openSystemAutomountInFinder?: boolean
  source?: 'manual' | 'autoMount' | 'autoRetry'
}

interface MountAttempt {
  mount: StoredMountConfig
  attemptId: string
  startedAt: number
  retryCount: number
  epoch: number
  source: NonNullable<MountOperationOptions['source']>
  openSystemAutomountInFinder: boolean
}

export interface RefreshAllProbeResult {
  ok: boolean
  statuses: MountStatus[]
  error?: string
}

function createAttemptId(configId: string): string {
  return `${configId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function createDiagnostics(
  attemptId: string,
  stage: string,
  startedAt: number,
  exitCode?: number | null,
  networkProbe?: NetworkProbe,
  signal?: NodeJS.Signals | null
): MountDiagnostics {
  return {
    attemptId,
    stage,
    durationMs: Date.now() - startedAt,
    exitCode,
    networkProbe,
    signal
  }
}

async function probeSystemShares(): Promise<MountedSMBSharesProbeResult> {
  if (typeof probeMountedSMBShares === 'function') {
    return probeMountedSMBShares()
  }

  try {
    const shares = await getMountedSMBShares()
    return { ok: true, shares }
  } catch (error: any) {
    return { ok: false, error: error?.message ?? String(error) }
  }
}

class MountManager {
  private statuses: Map<string, MountStatus> = new Map()
  private statusListeners: Set<(statuses: MountStatus[]) => void> = new Set()
  private operationQueues: Map<string, Promise<unknown>> = new Map()
  private operationEpochs: Map<string, number> = new Map()
  private mainWindow: BrowserWindow | null = null

  setMainWindow(window: BrowserWindow): void {
    this.mainWindow = window
  }

  clearMainWindow(): void {
    this.mainWindow = null
  }

  getStatus(configId: string): MountStatus | undefined {
    return this.statuses.get(configId)
  }

  getAllStatuses(): MountStatus[] {
    return Array.from(this.statuses.values())
  }

  onStatusesChanged(listener: (statuses: MountStatus[]) => void): () => void {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  removeStatus(configId: string): void {
    this.bumpEpoch(configId)
    const existed = this.statuses.delete(configId)
    if (existed) {
      this.notifyListeners()
    }
  }

  resetStatus(configId: string): void {
    this.bumpEpoch(configId)
    const existing = this.statuses.get(configId)
    if (!existing || existing.status !== 'error') {
      return
    }
    const nextStatus: MountStatus = {
      configId,
      status: 'disconnected',
      lastChecked: Date.now(),
      retryCount: 0
    }
    this.statuses.set(configId, nextStatus)
    this.notifyStatusChange(configId, nextStatus)
  }

  async refreshStatus(mount: StoredMountConfig): Promise<MountStatus> {
    const startEpoch = this.getEpoch(mount.id)
    const probe = await probeSystemShares()
    const existing = this.statuses.get(mount.id)

    if (!probe.ok || this.operationQueues.has(mount.id) || this.getEpoch(mount.id) !== startEpoch) {
      return existing ?? {
        configId: mount.id,
        status: 'disconnected',
        lastChecked: Date.now(),
        retryCount: 0
      }
    }

    const active = probe.shares.some(mounted => (
      mounted.mountPath === mount.mountPath || isSameMountIdentity(mounted, mount)
    ))
    const status = this.resolveRefreshedStatus(mount.id, active, existing)

    this.statuses.set(mount.id, status)
    this.notifyStatusChange(mount.id, status)
    await diagnosticLog('info', 'status.refresh', {
      ...getMountLogMetadata(mount),
      status: status.status,
      retryCount: status.retryCount
    })

    return status
  }

  async probeAndRefreshAllStatuses(): Promise<RefreshAllProbeResult> {
    const mounts = getMounts()
    const startEpochs = new Map(mounts.map(mount => [mount.id, this.getEpoch(mount.id)]))
    const probe = await probeSystemShares()

    if (!probe.ok) {
      await diagnosticLog('warn', 'status.refresh.failed', { error: probe.error })
      return { ok: false, statuses: this.getAllStatuses(), error: probe.error }
    }

    const activeMountIds = new Set(mounts.map(mount => mount.id))
    let removedAny = false
    for (const configId of Array.from(this.statuses.keys())) {
      if (!activeMountIds.has(configId)) {
        this.statuses.delete(configId)
        removedAny = true
      }
    }

    const statuses = mounts.map((mount): MountStatus => {
      const existing = this.statuses.get(mount.id)
      if (this.operationQueues.has(mount.id) || this.getEpoch(mount.id) !== startEpochs.get(mount.id)) {
        return existing ?? {
          configId: mount.id,
          status: 'disconnected',
          lastChecked: Date.now(),
          retryCount: 0
        }
      }

      const active = probe.shares.some(mounted => (
        mounted.mountPath === mount.mountPath || isSameMountIdentity(mounted, mount)
      ))
      const status = this.resolveRefreshedStatus(mount.id, active, existing)
      this.statuses.set(mount.id, status)
      this.sendStatusToRenderer(mount.id, status)
      return status
    })

    if (statuses.length > 0 || removedAny) {
      this.notifyListeners()
    }

    await Promise.all(mounts.map((mount, index) => diagnosticLog('info', 'status.refresh', {
      ...getMountLogMetadata(mount),
      status: statuses[index].status,
      retryCount: statuses[index].retryCount
    })))

    return { ok: true, statuses }
  }

  async refreshAllStatuses(): Promise<MountStatus[]> {
    const result = await this.probeAndRefreshAllStatuses()
    return result.statuses
  }

  async mount(
    configId: string,
    options: MountOperationOptions = {}
  ): Promise<MountOperationResult> {
    return this.enqueueOperation(configId, (epoch) => this.executeMount(configId, options, epoch))
  }

  async unmount(configId: string): Promise<{ success: boolean; error?: string }> {
    return this.enqueueOperation(configId, (epoch) => this.executeUnmount(configId, epoch))
  }

  async retryMount(
    configId: string,
    options: MountOperationOptions = {}
  ): Promise<MountOperationResult> {
    return this.enqueueOperation(configId, async (epoch) => {
      const mount = getMountById(configId)
      if (!mount) {
        return { success: false, error: 'Mount config not found' }
      }
      if (this.isStaleEpoch(configId, epoch)) {
        return { success: false, error: 'Mount operation superseded' }
      }

      const existing = this.statuses.get(configId)
      const nextRetryCount = (existing?.retryCount ?? 0) + 1
      if (existing) {
        this.statuses.set(configId, { ...existing, retryCount: nextRetryCount })
      }

      await diagnosticLog('info', 'mount.retry.start', {
        ...getMountLogMetadata(mount),
        retryCount: nextRetryCount,
        source: options.source ?? 'manual',
        openSystemAutomountInFinder: options.openSystemAutomountInFinder === true
      })

      await flushDNS()
      return this.executeMount(configId, options, epoch)
    })
  }

  private resolveRefreshedStatus(
    configId: string,
    active: boolean,
    existing?: MountStatus
  ): MountStatus {
    const now = Date.now()
    if (active) {
      return {
        configId,
        status: 'mounted',
        lastChecked: now,
        retryCount: 0,
        diagnostics: existing?.status === 'mounted' ? existing.diagnostics : undefined
      }
    }

    if (existing && (existing.status === 'pending' || existing.status === 'error')) {
      return {
        ...existing,
        lastChecked: now
      }
    }

    return {
      configId,
      status: 'disconnected',
      lastChecked: now,
      retryCount: existing?.retryCount ?? 0
    }
  }

  private getEpoch(configId: string): number {
    return this.operationEpochs.get(configId) ?? 0
  }

  private bumpEpoch(configId: string): number {
    const next = this.getEpoch(configId) + 1
    this.operationEpochs.set(configId, next)
    return next
  }

  private isStaleEpoch(configId: string, epoch: number): boolean {
    return this.getEpoch(configId) !== epoch || !getMountById(configId)
  }

  private enqueueOperation<T>(configId: string, task: (epoch: number) => Promise<T>): Promise<T> {
    const epoch = this.getEpoch(configId)
    const previous = this.operationQueues.get(configId) ?? Promise.resolve()
    const run = previous.catch(() => undefined).then(() => task(epoch))
    const cleanup = run.finally(() => {
      if (this.operationQueues.get(configId) === cleanup) {
        this.operationQueues.delete(configId)
      }
    })
    this.operationQueues.set(configId, cleanup)
    return run
  }

  private async executeMount(
    configId: string,
    options: MountOperationOptions,
    epoch: number
  ): Promise<MountOperationResult> {
    if (this.isStaleEpoch(configId, epoch)) {
      return { success: false, error: 'Mount operation superseded' }
    }

    const mount = getMountById(configId)
    if (!mount) {
      return { success: false, error: 'Mount config not found' }
    }

    const attempt = this.createMountAttempt(mount, options, epoch)
    await diagnosticLog('info', 'mount.start', {
      ...getMountLogMetadata(mount),
      retryCount: attempt.retryCount,
      attemptId: attempt.attemptId,
      stage: 'start',
      durationMs: 0,
      source: attempt.source,
      openSystemAutomountInFinder: attempt.openSystemAutomountInFinder
    })
    this.setPendingStatus(mount.id, attempt.retryCount, epoch)

    if (await isMountActive(mount.mountPath, mount)) {
      return this.completeSuccessfulMount(attempt, 'already-active')
    }

    if (isSystemAutomountPath(mount.mountPath)) {
      return this.mountSystemAutomount(attempt)
    }

    const password = getDecryptedPassword(mount)
    if (!password) {
      return this.completeFailedMount(attempt, 'credentials', 'Password not available', 'authentication', false)
    }

    return this.mountWithCredentials(attempt, password)
  }

  private async executeUnmount(
    configId: string,
    epoch: number
  ): Promise<{ success: boolean; error?: string }> {
    if (this.isStaleEpoch(configId, epoch)) {
      return { success: false, error: 'Unmount operation superseded' }
    }

    const mount = getMountById(configId)
    if (!mount) {
      return { success: false, error: 'Mount config not found' }
    }
    await diagnosticLog('info', 'mount.unmount.start', getMountLogMetadata(mount))

    const result = await unmountSMB(mount.mountPath)
    if (this.isStaleEpoch(configId, epoch)) {
      return result
    }

    if (result.success) {
      const status: MountStatus = {
        configId,
        status: 'disconnected',
        lastChecked: Date.now(),
        retryCount: 0
      }
      this.statuses.set(configId, status)
      this.notifyStatusChange(configId, status)
      await diagnosticLog('info', 'mount.unmount.result', {
        ...getMountLogMetadata(mount),
        success: true
      })
      this.showLocalizedNotification('unmounted', mount.name)
      return result
    }

    const probe = await probeSystemShares()
    const stillMounted = probe.ok
      ? probe.shares.some(mounted => mounted.mountPath === mount.mountPath || isSameMountIdentity(mounted, mount))
      : this.statuses.get(configId)?.status === 'mounted'

    const status: MountStatus = stillMounted
      ? {
          configId,
          status: 'mounted',
          lastChecked: Date.now(),
          retryCount: 0
        }
      : {
          configId,
          status: 'disconnected',
          lastChecked: Date.now(),
          retryCount: 0
        }

    this.statuses.set(configId, status)
    this.notifyStatusChange(configId, status)
    await diagnosticLog('error', 'mount.unmount.result', {
      ...getMountLogMetadata(mount),
      success: false,
      stillMounted,
      error: result.error
    })

    return result
  }

  private createMountAttempt(
    mount: StoredMountConfig,
    options: MountOperationOptions,
    epoch: number
  ): MountAttempt {
    return {
      mount,
      attemptId: createAttemptId(mount.id),
      startedAt: Date.now(),
      retryCount: this.statuses.get(mount.id)?.retryCount ?? 0,
      epoch,
      source: options.source ?? 'manual',
      openSystemAutomountInFinder: options.openSystemAutomountInFinder === true
    }
  }

  private setPendingStatus(configId: string, retryCount: number, epoch: number): void {
    if (this.isStaleEpoch(configId, epoch)) return
    const status: MountStatus = { configId, status: 'pending', lastChecked: Date.now(), retryCount }
    this.statuses.set(configId, status)
    this.notifyStatusChange(configId, status)
  }

  private async mountSystemAutomount(attempt: MountAttempt): Promise<MountOperationResult> {
    await diagnosticLog('info', 'mount.systemAutomount.start', this.getAttemptMetadata(attempt, 'system-automount'))
    const triggered = await triggerSystemAutomount(attempt.mount.mountPath, {
      openInFinder: attempt.openSystemAutomountInFinder,
      finderTarget: getFinderSMBUrl(attempt.mount)
    })
    await diagnosticLog('info', 'mount.systemAutomount.result', {
      ...this.getAttemptMetadata(attempt, 'system-automount'), triggered
    })
    if (await isMountActive(attempt.mount.mountPath, attempt.mount)) {
      return this.completeSuccessfulMount(attempt, 'system-automount')
    }
    return this.completeFailedMount(
      attempt,
      'system-automount',
      'System-managed SMB automount path is not active. Open it in Finder or choose an app-managed mount path outside /System/Volumes/Data/mnt/SMB.',
      'unknown',
      false
    )
  }

  private async mountWithCredentials(attempt: MountAttempt, password: string): Promise<MountOperationResult> {
    const result = await mountSMB(
      attempt.mount.server, attempt.mount.shareName, attempt.mount.username, password, attempt.mount.mountPath
    )
    const diagnostics = await this.getMountDiagnostics(attempt.mount.server, result, attempt.attemptId, attempt.startedAt)
    const errorDetails = result.error ? classifyMountError(result.error) : undefined
    if (result.success) {
      return this.completeSuccessfulMount(attempt, 'mount_smbfs', diagnostics)
    }
    return this.completeFailedMount(
      attempt, 'mount_smbfs', result.error ?? 'SMB mount failed', errorDetails?.category ?? 'unknown',
      errorDetails?.retryable ?? false, diagnostics
    )
  }

  private async completeSuccessfulMount(
    attempt: MountAttempt, stage: string, diagnostics = createDiagnostics(attempt.attemptId, stage, attempt.startedAt)
  ): Promise<MountOperationResult> {
    if (!this.isStaleEpoch(attempt.mount.id, attempt.epoch)) {
      const status: MountStatus = { configId: attempt.mount.id, status: 'mounted', lastChecked: Date.now(), retryCount: 0, diagnostics }
      this.statuses.set(attempt.mount.id, status)
      this.notifyStatusChange(attempt.mount.id, status)
      await diagnosticLog('info', 'mount.result', { ...this.getAttemptMetadata(attempt, stage, diagnostics), status: status.status })
      if (stage !== 'already-active') {
        this.showLocalizedNotification('mounted', attempt.mount.name)
      }
    }
    return {
      success: true, diagnostics, exitCode: diagnostics.exitCode, signal: diagnostics.signal
    }
  }

  private async completeFailedMount(
    attempt: MountAttempt, stage: string, error: string, errorCategory: MountStatus['errorCategory'], retryable: boolean,
    diagnostics = createDiagnostics(attempt.attemptId, stage, attempt.startedAt)
  ): Promise<MountOperationResult> {
    if (!this.isStaleEpoch(attempt.mount.id, attempt.epoch)) {
      const status: MountStatus = {
        configId: attempt.mount.id, status: 'error', lastChecked: Date.now(), retryCount: attempt.retryCount,
        errorMessage: error, errorCategory, retryable, diagnostics
      }
      this.statuses.set(attempt.mount.id, status)
      this.notifyStatusChange(attempt.mount.id, status)
      await diagnosticLog('error', 'mount.result', {
        ...this.getAttemptMetadata(attempt, stage, diagnostics), error, errorCategory, retryable, status: status.status
      })
    }
    return { success: false, error, errorCategory, retryable, diagnostics, exitCode: diagnostics.exitCode, signal: diagnostics.signal }
  }

  private getAttemptMetadata(attempt: MountAttempt, stage: string, diagnostics?: MountDiagnostics): Record<string, unknown> {
    return {
      ...getMountLogMetadata(attempt.mount), attemptId: attempt.attemptId, stage,
      durationMs: diagnostics?.durationMs ?? Date.now() - attempt.startedAt,
      exitCode: diagnostics?.exitCode, signal: diagnostics?.signal, source: attempt.source,
      networkProbe: diagnostics?.networkProbe,
      retryCount: attempt.retryCount, openSystemAutomountInFinder: attempt.openSystemAutomountInFinder
    }
  }

  private sendStatusToRenderer(configId: string, status: MountStatus): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('mount-status-changed', { configId, status })
    }
  }

  private notifyListeners(): void {
    const statuses = this.getAllStatuses()
    this.statusListeners.forEach(listener => listener(statuses))
  }

  private notifyStatusChange(configId: string, status: MountStatus): void {
    this.sendStatusToRenderer(configId, status)
    this.notifyListeners()
  }

  private async getMountDiagnostics(
    server: string,
    result: { success: boolean; error?: string; exitCode?: number | null; signal?: NodeJS.Signals | null },
    attemptId: string,
    startedAt: number
  ): Promise<MountDiagnostics> {
    const errorDetails = result.error ? classifyMountError(result.error) : undefined
    const shouldProbe = !result.success && (errorDetails?.category === 'network' || errorDetails?.category === 'unknown')
    const networkProbe = shouldProbe ? await probeSMBServer(server) : undefined
    return createDiagnostics(attemptId, 'mount_smbfs', startedAt, result.exitCode, networkProbe, result.signal)
  }

  private showLocalizedNotification(event: 'mounted' | 'unmounted', mountName: string): void {
    const settings = getSettings()
    if (!settings.showNotifications) {
      return
    }

    const body = settings.language === 'zh'
      ? (event === 'mounted' ? `${mountName} 已成功挂载` : `${mountName} 已成功卸载`)
      : (event === 'mounted' ? `${mountName} mounted successfully` : `${mountName} unmounted successfully`)

    new Notification({
      title: 'SMB Mounter',
      body
    }).show()
  }
}

export const mountManager = new MountManager()
