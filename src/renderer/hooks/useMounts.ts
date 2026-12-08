import { useState, useEffect, useCallback } from 'react'
import type {
  MountStatus as SharedMountStatus,
  MountWritePayload,
  RendererMountConfig
} from '../../types'

export type MountConfig = RendererMountConfig
export type MountStatus = SharedMountStatus

export function useMounts() {
  const [mounts, setMounts] = useState<MountConfig[]>([])
  const [statuses, setStatuses] = useState<Map<string, MountStatus>>(new Map())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const syncFromMain = useCallback(async (probeSystem: boolean) => {
    try {
      const [mountData, statusData] = await Promise.all([
        window.api.getMounts(),
        probeSystem ? window.api.refreshAllStatuses() : window.api.getAllStatuses()
      ])
      setMounts(mountData)

      const statusMap = new Map<string, MountStatus>()
      statusData.forEach(s => statusMap.set(s.configId, s))
      setStatuses(statusMap)
    } catch (error) {
      console.error('Failed to load mounts:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const loadMounts = useCallback(async () => {
    await syncFromMain(false)
  }, [syncFromMain])

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await syncFromMain(true)
    } finally {
      setRefreshing(false)
    }
  }, [syncFromMain])

  useEffect(() => {
    void loadMounts()

    const unsubscribeStatusChanged = window.api.onMountStatusChanged((data) => {
      setStatuses(prev => {
        const next = new Map(prev)
        next.set(data.configId, data.status)
        return next
      })
    })

    const unsubscribeRefreshAll = window.api.onRefreshAllMounts(() => {
      void loadMounts()
    })

    return () => {
      unsubscribeStatusChanged()
      unsubscribeRefreshAll()
    }
  }, [loadMounts])

  const addMount = async (mount: MountWritePayload) => {
    const result = await window.api.addMount(mount)
    await loadMounts()
    return result
  }

  const updateMount = async (id: string, updates: Partial<MountWritePayload>) => {
    const result = await window.api.updateMount(id, updates)
    await loadMounts()
    return result
  }

  const deleteMount = async (id: string) => {
    const result = await window.api.deleteMount(id)
    await loadMounts()
    return result
  }

  const mount = async (id: string) => window.api.mount(id)
  const unmount = async (id: string) => window.api.unmount(id)
  const retry = async (id: string) => window.api.retryMount(id)

  return {
    mounts,
    statuses,
    loading,
    refreshing,
    addMount,
    updateMount,
    deleteMount,
    mount,
    unmount,
    retry,
    refresh
  }
}
