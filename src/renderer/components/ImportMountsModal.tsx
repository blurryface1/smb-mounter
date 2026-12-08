import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useI18n } from '../i18n'
import type { DetectedMount } from '../../types'
import type { MountConfig } from '../hooks/useMounts'
import { getMountIdentityKey } from '../../core/mountIdentity'

export interface ImportResultSummary {
  imported: number
  failed: string[]
}

interface ImportMountsModalProps {
  existingMounts: MountConfig[]
  onImport: (mounts: DetectedMount[]) => Promise<ImportResultSummary>
  onClose: () => void
}

export default function ImportMountsModal({ existingMounts, onImport, onClose }: ImportMountsModalProps) {
  const { t } = useI18n()
  const [mounts, setMounts] = useState<DetectedMount[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)
  const [detectError, setDetectError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)

  const existingKeys = useMemo(
    () => new Set(existingMounts.map(mount => getMountIdentityKey(mount))),
    [existingMounts]
  )

  const loadDetectedMounts = useCallback(async () => {
    setLoading(true)
    setDetectError(null)
    setSelected(new Set())
    try {
      const result = await window.api.detectSystemMounts()
      if (!result.ok) {
        setMounts([])
        setDetectError(result.error || t.import.detectFailed)
      } else {
        setMounts(result.mounts)
      }
    } catch (error) {
      setMounts([])
      setDetectError(error instanceof Error ? error.message : t.import.detectFailed)
    } finally {
      setLoading(false)
    }
  }, [t.import.detectFailed])

  useEffect(() => {
    void loadDetectedMounts()
  }, [loadDetectedMounts])

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !importing) {
        event.stopPropagation()
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus?.()
    }
  }, [importing, onClose])

  const isAlreadyAdded = (mount: DetectedMount) => existingKeys.has(getMountIdentityKey(mount))

  const selectableIndices = mounts
    .map((mount, index) => (isAlreadyAdded(mount) ? -1 : index))
    .filter(index => index >= 0)

  const toggleSelect = (index: number) => {
    if (importing || isAlreadyAdded(mounts[index])) {
      return
    }
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }

  const handleImport = async () => {
    const toImport = mounts.filter((_, i) => selected.has(i))
    if (toImport.length === 0 || importing) {
      return
    }

    setImporting(true)
    setImportError(null)
    try {
      const summary = await onImport(toImport)
      if (summary.failed.length > 0) {
        setImportError(
          t.import.importPartialFailed
            .replace('{imported}', String(summary.imported))
            .replace('{failed}', String(summary.failed.length))
            .replace('{details}', summary.failed.join('; '))
        )
        setSelected(new Set())
      } else {
        onClose()
      }
    } catch (error) {
      setImportError(error instanceof Error ? error.message : t.form.validation.saveFailed)
    } finally {
      setImporting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 bg-black/35 backdrop-blur-sm flex items-center justify-center z-50 p-4 dark:bg-black/55"
      onClick={() => {
        if (!importing) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-mounts-title"
        className="glass-sheet animate-glass-pop rounded-[24px] w-full max-w-xl max-h-[82vh] flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-black/[0.07] flex items-center justify-between dark:border-white/10">
          <div>
            <h2 id="import-mounts-title" className="text-[16px] font-semibold tracking-[-0.015em] text-gray-900 dark:text-white">
              {t.import.title}
            </h2>
            <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">{t.import.description}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label={t.close}
            className="glass-btn-secondary w-7 h-7 rounded-full flex items-center justify-center text-gray-500 dark:text-gray-300 shrink-0"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5">
          {importError && (
            <div role="alert" className="mb-4 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-[12.5px] leading-5 text-red-700 dark:text-red-200">
              {importError}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10">
              <div className="w-7 h-7 rounded-full border-2 border-neutral-400/25 border-t-neutral-700 dark:border-white/20 dark:border-t-white animate-spin" />
            </div>
          ) : detectError ? (
            <div className="text-center py-8 space-y-3">
              <p role="alert" className="text-[13px] text-red-600 dark:text-red-300">{detectError}</p>
              <button
                type="button"
                onClick={() => void loadDetectedMounts()}
                className="glass-btn-secondary rounded-full px-4 py-1.5 text-[13px] font-medium"
              >
                {t.retry}
              </button>
            </div>
          ) : mounts.length === 0 ? (
            <div className="glass-group rounded-2xl text-center py-10 px-6 text-[13px] text-gray-500 dark:text-gray-400">
              {t.import.noMounts}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-3 px-1">
                <div className="text-[12px] text-gray-600 dark:text-gray-300">
                  {t.import.detected.replace('{count}', String(mounts.length))}
                </div>
                {selectableIndices.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected(new Set(selectableIndices))}
                      disabled={importing}
                      className="text-[12px] font-medium ink-primary hover:underline"
                    >
                      {t.import.selectAll}
                    </button>
                    <span className="text-gray-300 dark:text-gray-700">·</span>
                    <button
                      type="button"
                      onClick={() => setSelected(new Set())}
                      disabled={importing}
                      className="text-[12px] font-medium ink-primary hover:underline"
                    >
                      {t.import.deselectAll}
                    </button>
                  </div>
                )}
              </div>

              <div className="glass-group rounded-2xl divide-y divide-black/[0.06] overflow-hidden dark:divide-white/[0.08]">
                {mounts.map((mount, i) => {
                  const added = isAlreadyAdded(mount)
                  const isChecked = selected.has(i)
                  return (
                    <div
                      key={`${mount.server}/${mount.shareName}/${mount.mountPath}`}
                      onClick={() => toggleSelect(i)}
                      className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                        added
                          ? 'opacity-50'
                          : isChecked
                            ? 'bg-black/[0.06] cursor-pointer dark:bg-white/10'
                            : 'hover:bg-black/[0.03] cursor-pointer dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={added || importing}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => toggleSelect(i)}
                        className="mt-1 rounded border-neutral-400 accent-neutral-900 dark:accent-neutral-100"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-semibold text-gray-900 dark:text-white truncate">
                            {mount.shareName}
                          </span>
                          <span className="text-[12px] text-gray-500 dark:text-gray-400 truncate">
                            {mount.server}
                          </span>
                          {added && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/[0.06] text-gray-500 dark:bg-white/10 dark:text-gray-400 shrink-0">
                              {t.import.alreadyAdded}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11.5px] text-gray-500 dark:text-gray-400 break-all">
                          {mount.mountPath}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-black/[0.07] flex justify-end gap-2 dark:border-white/10">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="glass-btn-secondary rounded-full px-4 py-1.5 text-[13px] font-medium disabled:opacity-50"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={selected.size === 0 || importing}
            className="glass-btn-primary rounded-full px-4 py-1.5 text-[13px] font-medium disabled:opacity-45"
          >
            {importing ? t.import.importing : `${t.import.importSelected} (${selected.size})`}
          </button>
        </div>
      </div>
    </div>
  )
}
