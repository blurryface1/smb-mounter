/// <reference types="vite/client" />

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMounts, MountConfig } from '../hooks/useMounts'
import { useConfig } from '../hooks/useConfig'
import Sidebar from './Sidebar'
import StatusStrip from './StatusStrip'
import MountList from './MountList'
import SettingsView, { SettingsViewHandle } from './SettingsView'
import MountForm from './MountForm'
import ImportMountsModal, { ImportResultSummary } from './ImportMountsModal'
import ConfirmDialog from './ConfirmDialog'
import ToastBanner, { ToastMessage } from './ToastBanner'
import { ImportIcon, PlusIcon, RefreshIcon } from './Icons'
import { useI18n, Locale } from '../i18n'
import { getMountIdentityKey } from '../../core/mountIdentity'
import {
  filterMountsByView,
  getMountSummary,
  getServerGroups,
  ShareNavigationView
} from '../ui/mountPresentation'
import type { MountFormDraft } from '../ui/mountFormHelpers'
import type { DetectedMount } from '../../types'

const TOAST_DURATION_MS = 4000

export default function SettingsWindow() {
  const { t, locale, changeLanguage } = useI18n()
  const {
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
  } = useMounts()
  const { settings, updateSettings } = useConfig()

  const [activeView, setActiveView] = useState<ShareNavigationView>({ kind: 'all' })
  const [showForm, setShowForm] = useState(false)
  const [editingMount, setEditingMount] = useState<MountConfig | null>(null)
  const [showImportModal, setShowImportModal] = useState(false)
  const [deletingMount, setDeletingMount] = useState<MountConfig | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)
  const [batchOperating, setBatchOperating] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const languageMigratedRef = useRef(false)
  const navigatingRef = useRef(false)
  const settingsViewRef = useRef<SettingsViewHandle | null>(null)

  const hasModalOpen = showForm || showImportModal || Boolean(deletingMount)

  const showToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    setToast({ id: Date.now(), tone, text })
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, TOAST_DURATION_MS)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!settings || languageMigratedRef.current) {
      return
    }
    languageMigratedRef.current = true

    if (settings.language === 'zh' || settings.language === 'en') {
      if (settings.language !== locale) {
        changeLanguage(settings.language)
      }
    } else {
      void updateSettings({ language: locale })
    }
  }, [changeLanguage, locale, settings, updateSettings])

  useEffect(() => {
    const theme = settings?.theme ?? 'system'
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = () => {
      const shouldUseDark = theme === 'dark' || (theme === 'system' && mediaQuery.matches)
      document.documentElement.classList.toggle('dark', shouldUseDark)
      document.documentElement.style.colorScheme = shouldUseDark ? 'dark' : 'light'
    }

    applyTheme()

    if (theme !== 'system') {
      return undefined
    }

    mediaQuery.addEventListener('change', applyTheme)
    return () => mediaQuery.removeEventListener('change', applyTheme)
  }, [settings?.theme])

  const statusList = useMemo(() => Array.from(statuses.values()), [statuses])
  const summary = useMemo(() => getMountSummary(mounts, statusList), [mounts, statusList])
  const serverGroups = useMemo(() => getServerGroups(mounts, statusList), [mounts, statusList])
  const visibleMounts = useMemo(
    () => filterMountsByView(mounts, statuses, activeView),
    [activeView, mounts, statuses]
  )

  const attentionCount = useMemo(
    () => mounts.filter(item => {
      const current = statuses.get(item.id)?.status ?? 'disconnected'
      return current === 'error' || current === 'disconnected'
    }).length,
    [mounts, statuses]
  )

  const unmountedCount = useMemo(
    () => mounts.filter(item => {
      const current = statuses.get(item.id)?.status ?? 'disconnected'
      return current !== 'mounted' && current !== 'pending'
    }).length,
    [mounts, statuses]
  )

  useEffect(() => {
    if (activeView.kind === 'server') {
      const stillExists = serverGroups.some(group => group.serverKey === activeView.serverKey)
      if (!stillExists) {
        setActiveView({ kind: 'all' })
      }
    }
  }, [activeView, serverGroups])

  const requestNavigation = useCallback(async (nextView: ShareNavigationView) => {
    if (hasModalOpen || navigatingRef.current) {
      return
    }
    if (
      activeView.kind === nextView.kind &&
      (activeView.kind !== 'server' || (nextView.kind === 'server' && activeView.serverKey === nextView.serverKey))
    ) {
      return
    }

    navigatingRef.current = true
    try {
      if (activeView.kind === 'settings' && settingsViewRef.current) {
        const committed = await settingsViewRef.current.commitPendingChanges()
        if (!committed) {
          return
        }
      }
      setActiveView(nextView)
    } finally {
      navigatingRef.current = false
    }
  }, [activeView, hasModalOpen])

  const handleAddNew = () => {
    setEditingMount(null)
    setShowForm(true)
  }

  const handleEdit = (mountConfig: MountConfig) => {
    setEditingMount(mountConfig)
    setShowForm(true)
  }

  const handleSave = async (data: MountFormDraft, options?: { mountAfterSave?: boolean }) => {
    if (editingMount) {
      await updateMount(editingMount.id, data)
    } else {
      const addedMount = await addMount(data)
      if (options?.mountAfterSave) {
        try {
          const result = await mount(addedMount.id)
          if (!result.success) {
            showToast('error', result.error ? `${t.errors.mountFailed}: ${result.error}` : t.errors.mountFailed)
          } else {
            showToast('success', t.toast.mounted.replace('{name}', addedMount.name))
          }
        } catch (error) {
          const detail = error instanceof Error && error.message ? `: ${error.message}` : ''
          showToast('error', `${t.errors.mountFailed}${detail}`)
        }
      }
    }
    setShowForm(false)
    setEditingMount(null)
  }

  const handleConfirmDelete = async (shouldUnmount: boolean) => {
    if (!deletingMount) return
    setDeletingBusy(true)
    try {
      const target = deletingMount
      if (shouldUnmount) {
        const result = await unmount(target.id)
        if (!result.success) {
          showToast('error', result.error ? `${t.errors.unmountFailed}: ${result.error}` : t.errors.unmountFailed)
          return
        }
      }

      const deleted = await deleteMount(target.id)
      if (!deleted) {
        showToast('error', t.errors.deleteFailed)
        return
      }
      setDeletingMount(null)
      showToast('success', t.toast.deleted.replace('{name}', target.name))
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : t.errors.deleteFailed)
    } finally {
      setDeletingBusy(false)
    }
  }

  const handleOpenInFinder = async (mountConfig: MountConfig) => {
    try {
      const result = await window.api.openPathInFinder(mountConfig.mountPath)
      if (!result.success) {
        showToast('error', result.error ? `${t.errors.openInFinderFailed}: ${result.error}` : t.errors.openInFinderFailed)
      }
    } catch (error) {
      const detail = error instanceof Error && error.message ? `: ${error.message}` : ''
      showToast('error', `${t.errors.openInFinderFailed}${detail}`)
    }
  }

  const handleCopyPath = async (mountPath: string) => {
    try {
      await navigator.clipboard.writeText(mountPath)
      showToast('info', `${t.actions.pathCopied}: ${mountPath}`)
    } catch {
      showToast('error', t.errors.copyPathFailed)
    }
  }

  const handleMount = async (id: string) => {
    const target = mounts.find(item => item.id === id)
    try {
      const result = await mount(id)
      if (!result.success) {
        showToast('error', result.error ? `${t.errors.mountFailed}: ${result.error}` : t.errors.mountFailed)
      } else if (target) {
        showToast('success', t.toast.mounted.replace('{name}', target.name))
      }
    } catch (error) {
      const detail = error instanceof Error && error.message ? `: ${error.message}` : ''
      showToast('error', `${t.errors.mountFailed}${detail}`)
    }
  }

  const handleUnmount = async (id: string) => {
    const target = mounts.find(item => item.id === id)
    try {
      const result = await unmount(id)
      if (!result.success) {
        showToast('error', result.error ? `${t.errors.unmountFailed}: ${result.error}` : t.errors.unmountFailed)
      } else if (target) {
        showToast('success', t.toast.unmounted.replace('{name}', target.name))
      }
    } catch (error) {
      const detail = error instanceof Error && error.message ? `: ${error.message}` : ''
      showToast('error', `${t.errors.unmountFailed}${detail}`)
    }
  }

  const handleRetry = async (id: string) => {
    const target = mounts.find(item => item.id === id)
    try {
      const result = await retry(id)
      if (!result.success) {
        showToast('error', result.error ? `${t.errors.retryFailed}: ${result.error}` : t.errors.retryFailed)
      } else if (target) {
        showToast('success', t.toast.mounted.replace('{name}', target.name))
      }
    } catch (error) {
      const detail = error instanceof Error && error.message ? `: ${error.message}` : ''
      showToast('error', `${t.errors.retryFailed}${detail}`)
    }
  }

  const handleMountAll = async () => {
    const targets = mounts.filter(item => {
      const status = statuses.get(item.id)?.status ?? 'disconnected'
      return status !== 'mounted' && status !== 'pending'
    })
    if (targets.length === 0) {
      showToast('info', t.toast.batchNothingToMount)
      return
    }

    setBatchOperating(true)
    try {
      const results = await Promise.allSettled(targets.map(item => mount(item.id)))
      const succeeded = results.filter(r => r.status === 'fulfilled' && r.value.success).length
      const failed = results.length - succeeded
      showToast(
        failed > 0 ? 'error' : 'success',
        t.toast.batchMountDone.replace('{succeeded}', String(succeeded)).replace('{failed}', String(failed))
      )
    } finally {
      setBatchOperating(false)
    }
  }

  const handleUnmountAll = async () => {
    const targets = mounts.filter(item => statuses.get(item.id)?.status === 'mounted')
    if (targets.length === 0) {
      showToast('info', t.toast.batchNothingToUnmount)
      return
    }

    setBatchOperating(true)
    try {
      const results = await Promise.allSettled(targets.map(item => unmount(item.id)))
      const succeeded = results.filter(r => r.status === 'fulfilled' && r.value.success).length
      const failed = results.length - succeeded
      showToast(
        failed > 0 ? 'error' : 'success',
        t.toast.batchUnmountDone.replace('{succeeded}', String(succeeded)).replace('{failed}', String(failed))
      )
    } finally {
      setBatchOperating(false)
    }
  }

  const handleLanguageChange = (newLocale: Locale) => {
    changeLanguage(newLocale)
    void updateSettings({ language: newLocale })
  }

  const handleImport = async (detectedMounts: DetectedMount[]): Promise<ImportResultSummary> => {
    const existingKeys = new Set(mounts.map(mountConfig => getMountIdentityKey(mountConfig)))
    let imported = 0
    const failed: string[] = []

    for (const item of detectedMounts) {
      const key = getMountIdentityKey(item)
      if (existingKeys.has(key)) {
        continue
      }

      try {
        await addMount({
          name: item.shareName,
          server: item.server,
          shareName: item.shareName,
          username: item.username,
          mountPath: item.mountPath,
          password: '',
          autoMount: false,
          autoRetry: false,
          retryInterval: 30
        })
        existingKeys.add(key)
        imported += 1
      } catch (error) {
        const reason = error instanceof Error ? error.message : t.form.validation.saveFailed
        failed.push(`${item.shareName} (${reason})`)
      }
    }

    if (imported > 0 && failed.length === 0) {
      showToast('success', t.import.importSuccess.replace('{count}', String(imported)))
    }
    return { imported, failed }
  }

  const viewTitle = activeView.kind === 'all'
    ? t.sidebar.allShares
    : activeView.kind === 'mounted'
      ? t.sidebar.mountedShares
      : activeView.kind === 'attention'
        ? t.sidebar.attentionShares
        : activeView.kind === 'settings'
          ? t.settingsPage.title
          : activeView.label

  const deletingStatus = deletingMount ? (statuses.get(deletingMount.id)?.status ?? 'disconnected') : 'disconnected'

  return (
    <div className="apple-stage h-screen w-screen flex">
      <Sidebar
        activeView={activeView}
        totalCount={summary.total}
        mountedCount={summary.mounted}
        attentionCount={attentionCount}
        errorCount={summary.errors}
        serverGroups={serverGroups}
        checkInterval={settings?.checkInterval ?? 30}
        disabled={hasModalOpen}
        onSelectView={(nextView) => void requestNavigation(nextView)}
      />

      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="app-drag-region h-[56px] px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-baseline gap-2.5">
            <h1 className="text-[19px] font-semibold tracking-[-0.02em] ink-primary truncate">
              {viewTitle}
            </h1>
            {activeView.kind !== 'settings' && visibleMounts.length > 0 && (
              <span className="text-[13px] font-medium ink-tertiary shrink-0">
                {visibleMounts.length}
              </span>
            )}
          </div>

          {activeView.kind !== 'settings' && (
            <div className="app-no-drag flex items-center gap-2 shrink-0">
              <div className="glass-pill rounded-full p-1 flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => void refresh()}
                  disabled={refreshing}
                  title={refreshing ? t.refreshing : t.refresh}
                  aria-label={refreshing ? t.refreshing : t.refresh}
                  className="w-7 h-7 rounded-full flex items-center justify-center ink-secondary hover:ink-primary hover:bg-black/[0.06] transition-colors disabled:opacity-50 dark:hover:bg-white/10"
                >
                  <RefreshIcon size={14} className={refreshing ? 'animate-spin' : ''} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  title={t.import.title}
                  aria-label={t.import.title}
                  className="w-7 h-7 rounded-full flex items-center justify-center ink-secondary hover:ink-primary hover:bg-black/[0.06] transition-colors dark:hover:bg-white/10"
                >
                  <ImportIcon size={14} />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddNew}
                className="glass-btn-primary rounded-full px-3.5 py-1.5 text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <PlusIcon size={14} />
                <span>{t.add}</span>
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 overflow-y-auto px-6 pb-6">
          {activeView.kind === 'settings' ? (
            <SettingsView
              ref={settingsViewRef}
              settings={settings}
              locale={locale}
              onLanguageChange={handleLanguageChange}
              onUpdateSettings={updateSettings}
            />
          ) : (
            <div className="max-w-3xl">
              <StatusStrip
                total={summary.total}
                mounted={summary.mounted}
                errors={summary.errors}
                unmountedCount={unmountedCount}
                batchOperating={batchOperating}
                onInspectErrors={() => void requestNavigation({ kind: 'attention' })}
                onMountAll={() => void handleMountAll()}
                onUnmountAll={() => void handleUnmountAll()}
              />

              <MountList
                mounts={visibleMounts}
                totalMountCount={mounts.length}
                statuses={statuses}
                loading={loading}
                onAddNew={handleAddNew}
                onOpenImport={() => setShowImportModal(true)}
                onShowAll={() => void requestNavigation({ kind: 'all' })}
                onMount={handleMount}
                onUnmount={handleUnmount}
                onRetry={handleRetry}
                onEdit={handleEdit}
                onOpenInFinder={handleOpenInFinder}
                onCopyPath={handleCopyPath}
                onDelete={setDeletingMount}
              />
            </div>
          )}
        </main>
      </div>

      {showForm && (
        <MountForm
          mount={editingMount}
          mounts={mounts}
          onSave={handleSave}
          onCancel={() => {
            setShowForm(false)
            setEditingMount(null)
          }}
        />
      )}

      {showImportModal && (
        <ImportMountsModal
          existingMounts={mounts}
          onImport={handleImport}
          onClose={() => setShowImportModal(false)}
        />
      )}

      {deletingMount && (
        <ConfirmDialog
          title={t.confirmDeleteTitle}
          message={t.confirmDelete.replace('{name}', deletingMount.name)}
          confirmLabel={t.delete}
          cancelLabel={t.cancel}
          destructive
          checkboxLabel={deletingStatus === 'mounted' ? t.confirmUnmountOnDelete : undefined}
          defaultCheckboxChecked={deletingStatus === 'mounted'}
          busy={deletingBusy}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingMount(null)}
        />
      )}

      <ToastBanner toast={toast} closeLabel={t.close} onDismiss={() => setToast(null)} />
    </div>
  )
}
