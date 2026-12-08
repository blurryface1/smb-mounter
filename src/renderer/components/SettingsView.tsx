import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { AppSettings } from '../hooks/useConfig'
import { Locale, useI18n } from '../i18n'
import { DEFAULT_MOUNT_PATH } from '../../types'
import { validateCheckIntervalDraft, validateDefaultMountPathDraft } from '../ui/mountFormHelpers'
import { DocumentIcon, GlobeIcon } from './Icons'

export interface SettingsViewHandle {
  commitPendingChanges: () => Promise<boolean>
}

interface SettingsViewProps {
  settings?: AppSettings | null
  locale: Locale
  onLanguageChange: (locale: Locale) => void
  onUpdateSettings: (settings: Partial<AppSettings>) => Promise<unknown>
}

interface AppleToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}

function AppleToggle({ checked, onChange, label }: AppleToggleProps) {
  return (
    <label className="relative inline-flex items-center cursor-pointer shrink-0">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only peer"
      />
      <div className="w-[42px] h-[25px] rounded-full bg-black/15 dark:bg-white/20 transition-colors peer-checked:bg-neutral-800 dark:peer-checked:bg-neutral-100 peer-focus-visible:ring-2 peer-focus-visible:ring-neutral-400 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:w-[21px] after:h-[21px] after:rounded-full after:bg-white dark:peer-checked:after:bg-neutral-900 after:shadow-[0_2px_6px_rgba(0,0,0,0.22)] after:transition-transform peer-checked:after:translate-x-[17px]" />
    </label>
  )
}

function ThemePreviewThumb({ mode }: { mode: 'system' | 'light' | 'dark' }) {
  const renderMiniWindow = (dark: boolean) => (
    <div className={`w-full h-full flex p-1.5 gap-1 ${dark ? 'bg-[#181818]' : 'bg-[#efefef]'}`}>
      <div className={`w-5 rounded-[4px] p-1 space-y-1 ${dark ? 'bg-[#262626]' : 'bg-white/95'}`}>
        <div className="flex gap-0.5">
          <span className="w-1 h-1 rounded-full bg-[#ff5f57]" />
          <span className="w-1 h-1 rounded-full bg-[#febc2e]" />
          <span className="w-1 h-1 rounded-full bg-[#28c840]" />
        </div>
        <div className={`h-1 rounded-full ${dark ? 'bg-white/60' : 'bg-neutral-700/70'}`} />
        <div className={`h-1 rounded-full ${dark ? 'bg-white/15' : 'bg-black/10'}`} />
      </div>
      <div className="flex-1 space-y-1 pt-0.5">
        <div className={`h-2.5 rounded-[4px] ${dark ? 'bg-[#2c2c2c]' : 'bg-white'}`} />
        <div className={`h-4 rounded-[4px] ${dark ? 'bg-[#2c2c2c]' : 'bg-white'}`} />
      </div>
    </div>
  )

  if (mode === 'system') {
    return (
      <div className="h-12 w-full rounded-[10px] border border-black/10 dark:border-white/15 overflow-hidden flex">
        <div className="w-1/2 h-full overflow-hidden">{renderMiniWindow(false)}</div>
        <div className="w-1/2 h-full overflow-hidden border-l border-black/15 dark:border-white/15">
          {renderMiniWindow(true)}
        </div>
      </div>
    )
  }

  return (
    <div className="h-12 w-full rounded-[10px] border border-black/10 dark:border-white/15 overflow-hidden">
      {renderMiniWindow(mode === 'dark')}
    </div>
  )
}

const SettingsView = forwardRef<SettingsViewHandle, SettingsViewProps>(function SettingsView(
  { settings, locale, onLanguageChange, onUpdateSettings },
  ref
) {
  const { t } = useI18n()
  const currentTheme = settings?.theme ?? 'system'
  const savedMountPath = settings?.defaultMountPath || DEFAULT_MOUNT_PATH
  const savedCheckInterval = settings?.checkInterval ?? 30

  const [mountPathDraft, setMountPathDraft] = useState(savedMountPath)
  const [mountPathError, setMountPathError] = useState<string | null>(null)
  const [intervalDraft, setIntervalDraft] = useState(String(savedCheckInterval))
  const [intervalError, setIntervalError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const inFlightCommitRef = useRef<Promise<boolean> | null>(null)
  const mountPathDraftRef = useRef(savedMountPath)
  const intervalDraftRef = useRef(String(savedCheckInterval))
  mountPathDraftRef.current = mountPathDraft
  intervalDraftRef.current = intervalDraft

  useEffect(() => {
    setMountPathDraft(savedMountPath)
    setMountPathError(null)
  }, [savedMountPath])

  useEffect(() => {
    setIntervalDraft(String(savedCheckInterval))
    setIntervalError(null)
  }, [savedCheckInterval])

  const commitPendingChanges = useCallback(async (): Promise<boolean> => {
    if (inFlightCommitRef.current) {
      await inFlightCommitRef.current
    }

    const run = (async (): Promise<boolean> => {
      const currentPath = mountPathDraftRef.current
      const currentInterval = intervalDraftRef.current
      const validatedPath = validateDefaultMountPathDraft(currentPath)
      const validatedInterval = validateCheckIntervalDraft(currentInterval)

      if (!validatedPath) {
        setMountPathError(t.settingsPage.invalidMountPath)
      } else {
        setMountPathError(null)
      }

      if (validatedInterval === null) {
        setIntervalError(t.settingsPage.invalidCheckInterval)
      } else {
        setIntervalError(null)
      }

      if (!validatedPath || validatedInterval === null) {
        return false
      }

      const updates: Partial<AppSettings> = {}
      if (validatedPath !== savedMountPath) {
        updates.defaultMountPath = validatedPath
      }
      if (validatedInterval !== savedCheckInterval) {
        updates.checkInterval = validatedInterval
      }

      if (Object.keys(updates).length > 0) {
        try {
          await onUpdateSettings(updates)
        } catch (error) {
          setActionError(error instanceof Error ? error.message : t.form.validation.saveFailed)
          return false
        }
      }

      return true
    })()

    inFlightCommitRef.current = run
    try {
      return await run
    } finally {
      if (inFlightCommitRef.current === run) {
        inFlightCommitRef.current = null
      }
    }
  }, [
    onUpdateSettings,
    savedCheckInterval,
    savedMountPath,
    t.form.validation.saveFailed,
    t.settingsPage.invalidCheckInterval,
    t.settingsPage.invalidMountPath
  ])

  useImperativeHandle(ref, () => ({ commitPendingChanges }), [commitPendingChanges])

  const handleExternalAction = async (
    action: () => Promise<{ success: boolean; error?: string }>,
    fallbackError: string
  ) => {
    setActionError(null)
    try {
      const result = await action()
      if (!result.success) {
        setActionError(result.error ? `${fallbackError}: ${result.error}` : fallbackError)
      }
    } catch {
      setActionError(fallbackError)
    }
  }

  const handleChooseDefaultMountPath = async () => {
    const initialPath = validateDefaultMountPathDraft(mountPathDraft) || savedMountPath
    const selectedPath = await window.api.selectDirectory(initialPath)
    if (selectedPath) {
      setMountPathDraft(selectedPath)
      setMountPathError(null)
      await onUpdateSettings({ defaultMountPath: selectedPath })
    }
  }

  return (
    <div className="max-w-2xl space-y-4 pb-10">
      {/* Appearance & Language */}
      <section className="glass-card rounded-[18px] p-4 space-y-4">
        <div className="space-y-2.5">
          <h3 className="text-[13px] font-semibold ink-primary">{t.settingsPage.theme}</h3>
          <div className="grid grid-cols-3 gap-3">
            {(['system', 'light', 'dark'] as const).map(theme => {
              const active = currentTheme === theme
              return (
                <button
                  key={theme}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void onUpdateSettings({ theme })}
                  className={`rounded-2xl p-2 border text-center transition-all ${
                    active
                      ? 'border-neutral-800/70 bg-black/[0.05] ring-2 ring-black/10 dark:border-white/55 dark:bg-white/10 dark:ring-white/15'
                      : 'border-black/[0.07] bg-black/[0.02] hover:bg-black/[0.04] dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <ThemePreviewThumb mode={theme} />
                  <span
                    className={`mt-2 block text-[12px] font-medium ${
                      active ? 'ink-primary' : 'ink-secondary'
                    }`}
                  >
                    {t.settingsPage.themeOptions[theme]}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="border-t glass-divider pt-3.5 flex items-center justify-between gap-4">
          <span className="text-[13px] font-medium ink-primary">{t.settingsPage.language}</span>
          <div className="glass-segmented rounded-full p-0.5 grid grid-cols-2 w-44 gap-0.5">
            <button
              type="button"
              aria-pressed={locale === 'zh'}
              onClick={() => onLanguageChange('zh')}
              className={`py-1 text-[12.5px] font-medium rounded-full transition-all ${
                locale === 'zh' ? 'glass-segmented-active ink-primary' : 'ink-secondary'
              }`}
            >
              {t.settingsPage.languageZh}
            </button>
            <button
              type="button"
              aria-pressed={locale === 'en'}
              onClick={() => onLanguageChange('en')}
              className={`py-1 text-[12.5px] font-medium rounded-full transition-all ${
                locale === 'en' ? 'glass-segmented-active ink-primary' : 'ink-secondary'
              }`}
            >
              {t.settingsPage.languageEn}
            </button>
          </div>
        </div>
      </section>

      {/* Startup & Notifications */}
      <section className="glass-card rounded-[18px] p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[13.5px] font-medium ink-primary">{t.settingsPage.launchAtLogin}</span>
          <AppleToggle
            label={t.settingsPage.launchAtLogin}
            checked={settings?.launchAtLogin || false}
            onChange={(checked) => void onUpdateSettings({ launchAtLogin: checked })}
          />
        </div>

        <div className="border-t glass-divider pt-3.5 flex items-center justify-between gap-4">
          <span className="text-[13.5px] font-medium ink-primary">{t.settingsPage.showNotifications}</span>
          <AppleToggle
            label={t.settingsPage.showNotifications}
            checked={settings?.showNotifications || false}
            onChange={(checked) => void onUpdateSettings({ showNotifications: checked })}
          />
        </div>
      </section>

      {/* Mount Defaults & Polling */}
      <section className="glass-card rounded-[18px] p-4 space-y-4">
        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium ink-primary">
            {t.settingsPage.defaultMountPath}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={mountPathDraft}
              onChange={(event) => {
                setMountPathDraft(event.target.value)
                if (mountPathError) setMountPathError(null)
              }}
              onBlur={() => void commitPendingChanges()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur()
                }
              }}
              className={`glass-input min-w-0 flex-1 px-3 py-1.5 text-[13px] font-mono rounded-xl ${
                mountPathError ? '!border-red-500' : ''
              }`}
            />
            <button
              type="button"
              onClick={() => void handleChooseDefaultMountPath()}
              className="glass-btn-secondary rounded-xl px-3.5 py-1.5 text-[12.5px] font-medium shrink-0"
            >
              {t.form.chooseMountPath}
            </button>
          </div>
          {mountPathError && (
            <p role="alert" className="text-[12px] text-red-600 dark:text-red-300">{mountPathError}</p>
          )}
        </div>

        <div className="border-t glass-divider pt-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <label className="block text-[13px] font-medium ink-primary">
                {t.settingsPage.checkInterval}
              </label>
              <p className="text-[12px] ink-tertiary">{t.settingsPage.checkIntervalRange}</p>
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={intervalDraft}
              onChange={(event) => {
                setIntervalDraft(event.target.value)
                if (intervalError) setIntervalError(null)
              }}
              onBlur={() => void commitPendingChanges()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.currentTarget.blur()
                }
              }}
              className={`glass-input w-20 px-2.5 py-1.5 text-center text-[13px] rounded-xl ${
                intervalError ? '!border-red-500' : ''
              }`}
            />
          </div>
          {intervalError && (
            <p role="alert" className="text-[12px] text-red-600 dark:text-red-300">{intervalError}</p>
          )}
        </div>
      </section>

      {/* Diagnostics & Local Network */}
      <section className="glass-card rounded-[18px] p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-medium ink-primary">{t.settingsPage.diagnosticMode}</h3>
            <p className="mt-0.5 text-[12px] leading-5 ink-secondary">
              {t.settingsPage.diagnosticModeHint}
            </p>
          </div>
          <AppleToggle
            label={t.settingsPage.diagnosticMode}
            checked={settings?.diagnosticMode || false}
            onChange={(checked) => void onUpdateSettings({ diagnosticMode: checked })}
          />
        </div>

        <div className="border-t glass-divider pt-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] leading-5 ink-secondary max-w-md">
            {t.settingsPage.localNetworkHint}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleExternalAction(
                () => window.api.openDiagnosticLogFile(),
                t.errors.openDiagnosticLogFailed
              )}
              className="glass-btn-secondary rounded-full inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-medium"
            >
              <DocumentIcon size={14} />
              <span>{t.settingsPage.openDiagnosticLog}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExternalAction(
                () => window.api.openLocalNetworkSettings(),
                t.errors.openLocalNetworkSettingsFailed
              )}
              className="glass-btn-secondary rounded-full inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] font-medium"
            >
              <GlobeIcon size={14} />
              <span>{t.settingsPage.openLocalNetworkSettings}</span>
            </button>
          </div>
        </div>

        {actionError && (
          <p role="alert" className="text-[12px] leading-5 text-red-600 dark:text-red-300">{actionError}</p>
        )}
      </section>
    </div>
  )
})

export default SettingsView
