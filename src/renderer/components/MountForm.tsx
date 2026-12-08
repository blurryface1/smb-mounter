import React, { useState, useEffect, useRef } from 'react'
import { MountConfig } from '../hooks/useMounts'
import { useConfig } from '../hooks/useConfig'
import { useI18n } from '../i18n'
import { getGeneratedMountPath } from '../ui/shareDiscoveryPresentation'
import { getMountDefaultName } from '../ui/mountPresentation'
import {
  MountFormDraft,
  validateMountFormDraft,
  validateShareListDraft
} from '../ui/mountFormHelpers'
import ShareDiscoverySection from './ShareDiscoverySection'
import {
  DEFAULT_MOUNT_PATH,
  DiscoveredSMBServer,
  DiscoveredSMBShare,
  TestConnectionResult
} from '../../types'

interface MountFormProps {
  mount?: MountConfig | null
  mounts: MountConfig[]
  onSave: (data: MountFormDraft, options?: { mountAfterSave?: boolean }) => Promise<void>
  onCancel: () => void
}

type FormMode = 'browse' | 'manual'

const emptyForm: MountFormDraft = {
  name: '',
  server: '',
  shareName: '',
  username: '',
  password: '',
  mountPath: '',
  autoMount: false,
  autoRetry: false,
  retryInterval: 30
}

const inputClass = 'glass-input w-full px-3 py-2 text-[13px] rounded-xl'

export default function MountForm({ mount, mounts, onSave, onCancel }: MountFormProps) {
  const { t } = useI18n()
  const { settings } = useConfig()
  const [formData, setFormData] = useState<MountFormDraft>(emptyForm)
  const [mode, setMode] = useState<FormMode>(mount ? 'manual' : 'browse')
  const [servers, setServers] = useState<DiscoveredSMBServer[]>([])
  const [selectedServer, setSelectedServer] = useState('')
  const [shares, setShares] = useState<DiscoveredSMBShare[]>([])
  const [hasListedShares, setHasListedShares] = useState(false)
  const [includeHidden, setIncludeHidden] = useState(false)
  const [discoveringServers, setDiscoveringServers] = useState(false)
  const [listingShares, setListingShares] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [testingConnection, setTestingConnection] = useState(false)
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const focusable = dialogRef.current?.querySelector<HTMLElement>('input, button')
    focusable?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        event.stopPropagation()
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus?.()
    }
  }, [onCancel, saving])

  useEffect(() => {
    setError(null)
    setTestResult(null)
    if (mount) {
      setFormData({
        name: mount.name,
        server: mount.server,
        shareName: mount.shareName,
        username: mount.username,
        password: '',
        mountPath: mount.mountPath,
        autoMount: mount.autoMount,
        autoRetry: mount.autoRetry,
        retryInterval: mount.retryInterval
      })
      setMode('manual')
    } else {
      setFormData({
        ...emptyForm,
        mountPath: settings?.defaultMountPath || DEFAULT_MOUNT_PATH
      })
      setMode('browse')
      setSelectedServer('')
      setShares([])
      setHasListedShares(false)
    }
  }, [mount, settings])

  const discoverServers = async () => {
    setError(null)
    setDiscoveringServers(true)
    try {
      setServers(await window.api.discoverSMBServers())
    } catch {
      setError(t.form.validation.discoverServersFailed)
    } finally {
      setDiscoveringServers(false)
    }
  }

  useEffect(() => {
    if (!mount) {
      void discoverServers()
    }
  }, [mount])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target
    setTestResult(null)
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox'
        ? checked
        : type === 'number'
          ? Number(value)
          : value
    }))
  }

  const applySelectedDirectory = async (requireSystemMount: boolean) => {
    setError(null)
    try {
      const initialPath = formData.mountPath || settings?.defaultMountPath || DEFAULT_MOUNT_PATH
      const selectedPath = await window.api.selectDirectory(initialPath)
      if (!selectedPath) return

      const systemMount = await window.api.resolveSystemMountForPath(selectedPath)
      if (!systemMount) {
        if (requireSystemMount) {
          setError(t.form.chooseMountedShareHint)
          return
        }
        setFormData(prev => ({ ...prev, mountPath: selectedPath }))
        return
      }

      setFormData(prev => ({
        ...prev,
        name: prev.name.trim() ? prev.name : systemMount.shareName,
        server: systemMount.server,
        shareName: systemMount.shareName,
        username: systemMount.username,
        mountPath: systemMount.mountPath
      }))
    } catch {
      setError(t.form.validation.chooseDirectoryFailed)
    }
  }

  const handleServerChange = (nextServer: string) => {
    setSelectedServer(nextServer)
    setShares([])
    setHasListedShares(false)
    setError(null)
    setFormData(prev => ({
      ...prev,
      name: '',
      server: '',
      shareName: '',
      mountPath: settings?.defaultMountPath || DEFAULT_MOUNT_PATH
    }))
  }

  const handleListShares = async () => {
    setError(null)
    const validationKey = validateShareListDraft(selectedServer, formData.username, formData.password)
    if (validationKey) {
      setError(t.form.validation[validationKey])
      return
    }

    setListingShares(true)
    try {
      const listedShares = await window.api.listSMBShares({
        server: selectedServer,
        username: formData.username,
        password: formData.password,
        includeHidden
      })
      setShares(listedShares)
      setHasListedShares(true)
    } catch {
      setError(t.form.validation.listSharesFailed)
    } finally {
      setListingShares(false)
    }
  }

  const handleSelectShare = (share: DiscoveredSMBShare) => {
    const defaultMountPath = settings?.defaultMountPath || DEFAULT_MOUNT_PATH
    const defaultName = getMountDefaultName(selectedServer, share.shareName, mounts)
    setFormData(prev => ({
      ...prev,
      name: defaultName,
      server: selectedServer,
      shareName: share.shareName,
      mountPath: getGeneratedMountPath(defaultMountPath, share.shareName)
    }))
  }

  const handleTestConnection = async () => {
    setError(null)
    setTestResult(null)
    const server = formData.server.trim()
    if (!server) {
      setError(t.form.validation.serverRequired)
      return
    }

    setTestingConnection(true)
    try {
      const result = await window.api.testSMBConnection({
        server,
        shareName: formData.shareName.trim() || undefined,
        username: formData.username.trim() || undefined,
        password: formData.password || undefined,
        configId: mount?.id
      })
      setTestResult(result)
    } catch {
      setTestResult({
        success: false,
        stage: 'network',
        networkReachable: false,
        durationMs: 0,
        error: t.form.testFailed
      })
    } finally {
      setTestingConnection(false)
    }
  }

  const saveForm = async (mountAfterSave: boolean) => {
    setError(null)
    const validationKey = validateMountFormDraft(formData, Boolean(mount))
    if (validationKey) {
      setError(t.form.validation[validationKey])
      return
    }

    setSaving(true)
    try {
      await onSave(formData, { mountAfterSave })
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t.form.validation.saveFailed)
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void saveForm(false)
  }

  return (
    <div className="fixed inset-0 bg-black/35 backdrop-blur-sm flex items-center justify-center z-50 p-4 dark:bg-black/55">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mount-form-title"
        className="glass-sheet animate-glass-pop rounded-[24px] w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-black/[0.07] flex items-center justify-between dark:border-white/10">
          <h2 id="mount-form-title" className="text-[16px] font-semibold tracking-[-0.015em] text-gray-900 dark:text-white">
            {mount ? t.form.editTitle : t.form.addTitle}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            aria-label={t.cancel}
            className="glass-btn-secondary w-7 h-7 rounded-full flex items-center justify-center text-gray-500 dark:text-gray-300"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div role="alert" className="rounded-2xl border border-red-500/25 bg-red-500/10 text-red-700 px-3.5 py-2.5 text-[13px] dark:text-red-200">
              {error}
            </div>
          )}

          {!mount && (
            <div className="glass-segmented rounded-full p-1 grid grid-cols-2 gap-1">
              <button
                type="button"
                aria-pressed={mode === 'browse'}
                onClick={() => setMode('browse')}
                className={`px-3 py-1.5 text-[13px] font-medium rounded-full transition-all ${
                  mode === 'browse'
                    ? 'glass-segmented-active text-gray-900 dark:text-white'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
                }`}
              >
                {t.form.browseMode}
              </button>
              <button
                type="button"
                aria-pressed={mode === 'manual'}
                onClick={() => setMode('manual')}
                className={`px-3 py-1.5 text-[13px] font-medium rounded-full transition-all ${
                  mode === 'manual'
                    ? 'glass-segmented-active text-gray-900 dark:text-white'
                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'
                }`}
              >
                {t.form.manualMode}
              </button>
            </div>
          )}

          {!mount && mode === 'browse' && (
            <ShareDiscoverySection
              servers={servers}
              selectedServer={selectedServer}
              shares={shares}
              hasListedShares={hasListedShares}
              includeHidden={includeHidden}
              discoveringServers={discoveringServers}
              listingShares={listingShares}
              showPassword={showPassword}
              formData={formData}
              mounts={mounts}
              onServerChange={handleServerChange}
              onRefreshServers={() => void discoverServers()}
              onFieldChange={handleChange}
              onTogglePassword={() => setShowPassword(prev => !prev)}
              onIncludeHiddenChange={setIncludeHidden}
              onListShares={() => void handleListShares()}
              onSelectShare={handleSelectShare}
              onChooseDirectory={() => void applySelectedDirectory(false)}
            />
          )}

          {(mount || mode === 'manual') && (
            <>
              <section className="glass-group rounded-2xl p-4 space-y-3.5">
                <h3 className="text-[13px] font-semibold text-gray-900 dark:text-white">
                  {t.form.locationSection}
                </h3>

                <div>
                  <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                    {t.form.name}
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className={inputClass}
                    placeholder={t.form.name}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                      {t.form.server}
                    </label>
                    <input
                      type="text"
                      name="server"
                      value={formData.server}
                      onChange={handleChange}
                      className={inputClass}
                      placeholder={t.form.serverPlaceholder}
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                      {t.form.shareName}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        name="shareName"
                        value={formData.shareName}
                        onChange={handleChange}
                        className={`min-w-0 flex-1 ${inputClass}`}
                        placeholder={t.form.shareNamePlaceholder}
                      />
                      <button
                        type="button"
                        onClick={() => void applySelectedDirectory(true)}
                        title={t.form.chooseMountedShareHint}
                        className="glass-btn-secondary rounded-xl px-2.5 py-2 text-[12px] font-medium shrink-0"
                      >
                        {t.form.chooseMountedShare}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                    {t.form.mountPath}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      name="mountPath"
                      value={formData.mountPath}
                      onChange={handleChange}
                      className={`min-w-0 flex-1 font-mono ${inputClass}`}
                      placeholder={t.form.mountPathPlaceholder}
                    />
                    <button
                      type="button"
                      onClick={() => void applySelectedDirectory(false)}
                      className="glass-btn-secondary rounded-xl px-3 py-2 text-[12px] font-medium shrink-0"
                    >
                      {t.form.chooseMountPath}
                    </button>
                  </div>
                  <p className="mt-1 text-[11.5px] text-gray-500 dark:text-gray-400">{t.form.chooseMountPathHint}</p>
                </div>
              </section>

              <section className="glass-group rounded-2xl p-4 space-y-3.5">
                <h3 className="text-[13px] font-semibold text-gray-900 dark:text-white">
                  {t.form.credentialsSection}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                      {t.form.username}
                    </label>
                    <input
                      type="text"
                      name="username"
                      value={formData.username}
                      onChange={handleChange}
                      className={inputClass}
                      placeholder={t.form.username}
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                      {t.form.password}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        className={`${inputClass} pr-9`}
                        placeholder={mount ? t.form.passwordPlaceholderEdit : t.form.password}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(prev => !prev)}
                        aria-label={showPassword ? t.form.hidePassword : t.form.showPassword}
                        title={showPassword ? t.form.hidePassword : t.form.showPassword}
                        className="absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                      >
                        {showPassword ? (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void handleTestConnection()}
                    disabled={testingConnection || !formData.server.trim()}
                    className="glass-btn-secondary rounded-full px-3.5 py-1.5 text-[12px] font-medium disabled:opacity-45"
                  >
                    {testingConnection ? t.form.testingConnection : t.form.testConnection}
                  </button>
                  {testResult && (
                    <span
                      role="status"
                      className={`text-[12px] leading-5 ${
                        testResult.success
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-red-600 dark:text-red-300'
                      }`}
                    >
                      {testResult.success
                        ? (testResult.shareFound !== undefined
                            ? t.form.testSuccessVerified.replace('{ms}', String(testResult.durationMs))
                            : t.form.testSuccessReachable.replace('{ms}', String(testResult.durationMs)))
                        : `${t.form.testFailed}: ${testResult.error || ''}`}
                    </span>
                  )}
                </div>
              </section>
            </>
          )}

          <section className="glass-group rounded-2xl p-4 space-y-3">
            <h3 className="text-[13px] font-semibold text-gray-900 dark:text-white">
              {t.form.automationSection}
            </h3>
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 cursor-pointer text-[13px] text-gray-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  name="autoMount"
                  checked={formData.autoMount}
                  onChange={handleChange}
                  className="rounded border-neutral-400 accent-neutral-900 dark:accent-neutral-100"
                />
                <span>{t.form.autoMount}</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-[13px] text-gray-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  name="autoRetry"
                  checked={formData.autoRetry}
                  onChange={handleChange}
                  className="rounded border-neutral-400 accent-neutral-900 dark:accent-neutral-100"
                />
                <span>{t.form.autoRetry}</span>
              </label>
            </div>

            {formData.autoRetry && (
              <div className="flex items-center gap-3 pt-1">
                <label className="text-[12px] font-medium text-gray-600 dark:text-gray-300">
                  {t.form.retryInterval}
                </label>
                <input
                  type="number"
                  name="retryInterval"
                  value={formData.retryInterval}
                  onChange={handleChange}
                  min={5}
                  max={300}
                  className="glass-input w-24 px-3 py-1.5 text-[13px] rounded-xl"
                />
              </div>
            )}
          </section>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="glass-btn-secondary rounded-full px-4 py-1.5 text-[13px] font-medium"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="glass-btn-secondary rounded-full px-4 py-1.5 text-[13px] font-medium disabled:opacity-50"
            >
              {saving ? '...' : (mount ? t.save : t.form.saveOnly)}
            </button>
            {!mount && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveForm(true)}
                className="glass-btn-primary rounded-full px-4 py-1.5 text-[13px] font-medium disabled:opacity-50"
              >
                {saving ? '...' : t.form.saveAndMount}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
