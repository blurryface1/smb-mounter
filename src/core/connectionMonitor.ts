// src/core/connectionMonitor.ts
import { MountStatus } from '../types'
import { getMounts, getSettings } from './configStore'
import { mountManager, RefreshAllProbeResult } from './mountManager'

function shouldAutoRetryStatus(status?: MountStatus): boolean {
  if (!status) return false
  if (status.status === 'disconnected') return true
  return status.status === 'error' && status.retryable === true
}

async function probeAllStatuses(): Promise<RefreshAllProbeResult> {
  if (typeof mountManager.probeAndRefreshAllStatuses === 'function') {
    return mountManager.probeAndRefreshAllStatuses()
  }

  const statuses = await mountManager.refreshAllStatuses()
  return { ok: true, statuses }
}

class ConnectionMonitor {
  private intervalId: NodeJS.Timeout | null = null
  private resumeTimer: NodeJS.Timeout | null = null
  private checking = false
  private lastRetryAt: Map<string, number> = new Map()

  async start(): Promise<void> {
    if (this.intervalId) return

    const checkInterval = getSettings().checkInterval * 1000

    this.intervalId = setInterval(() => {
      void this.checkAllMounts()
    }, checkInterval)

    await this.runStartupCheck()
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer)
      this.resumeTimer = null
    }
  }

  async restart(): Promise<void> {
    this.stop()
    await this.start()
  }

  scheduleSystemResumeCheck(delayMs = 2500): void {
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer)
    }

    this.resumeTimer = setTimeout(() => {
      this.resumeTimer = null
      void this.checkAllMounts()
    }, delayMs)
  }

  async checkAllMounts(): Promise<void> {
    if (this.checking) return

    this.checking = true
    const mounts = getMounts()

    try {
      const probe = await probeAllStatuses()
      if (!probe.ok) {
        return
      }

      const statuses = new Map(probe.statuses.map(status => [status.configId, status]))

      for (const mount of mounts) {
        const status = statuses.get(mount.id)

        if (mount.autoRetry && shouldAutoRetryStatus(status) && this.canRetry(mount.id, mount.retryInterval)) {
          console.log(`Auto-retrying mount: ${mount.name}`)
          this.lastRetryAt.set(mount.id, Date.now())
          await mountManager.retryMount(mount.id, {
            source: 'autoRetry',
            openSystemAutomountInFinder: false
          })
        }
      }
    } finally {
      this.checking = false
    }
  }

  async checkAndRemount(): Promise<void> {
    const mounts = getMounts()
    const probe = await probeAllStatuses()
    if (!probe.ok) {
      return
    }

    const statuses = new Map(probe.statuses.map(status => [status.configId, status]))

    for (const mount of mounts) {
      if (mount.autoMount) {
        const status = statuses.get(mount.id)
        if (status?.status === 'disconnected') {
          await mountManager.mount(mount.id, {
            source: 'autoMount',
            openSystemAutomountInFinder: false
          })
        }
      }
    }
  }

  private async runStartupCheck(): Promise<void> {
    if (this.checking) return

    this.checking = true
    const mounts = getMounts()

    try {
      const probe = await probeAllStatuses()
      if (!probe.ok) {
        return
      }

      const statuses = new Map(probe.statuses.map(status => [status.configId, status]))

      for (const mount of mounts) {
        const status = statuses.get(mount.id)
        if (mount.autoMount && status?.status === 'disconnected') {
          const result = await mountManager.mount(mount.id, {
            source: 'autoMount',
            openSystemAutomountInFinder: false
          })
          if (!result.success && result.retryable === true && mount.autoRetry) {
            this.lastRetryAt.set(mount.id, Date.now())
          }
          continue
        }

        if (mount.autoRetry && shouldAutoRetryStatus(status) && this.canRetry(mount.id, mount.retryInterval)) {
          console.log(`Auto-retrying mount: ${mount.name}`)
          this.lastRetryAt.set(mount.id, Date.now())
          await mountManager.retryMount(mount.id, {
            source: 'autoRetry',
            openSystemAutomountInFinder: false
          })
        }
      }
    } finally {
      this.checking = false
    }
  }

  private canRetry(configId: string, retryInterval: number): boolean {
    const intervalMs = Math.max(retryInterval, 5) * 1000
    const lastRetry = this.lastRetryAt.get(configId) ?? 0
    return Date.now() - lastRetry >= intervalMs
  }
}

export const connectionMonitor = new ConnectionMonitor()
