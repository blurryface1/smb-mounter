import { useState, useEffect, useCallback } from 'react'
import type { AppSettings as SharedAppSettings } from '../../types'

export type AppSettings = SharedAppSettings

export function useConfig() {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [loading, setLoading] = useState(true)

  const loadSettings = useCallback(async () => {
    try {
      const data = await window.api.getSettings()
      setSettings(data)
    } catch (error) {
      console.error('Failed to load settings:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const updateSettings = useCallback(async (updates: Partial<AppSettings>) => {
    const result = await window.api.updateSettings(updates)
    setSettings(result)
    return result
  }, [])

  return { settings, updateSettings, refresh: loadSettings, loading }
}
