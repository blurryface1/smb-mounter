import React from 'react'
import type { DiscoveredSMBServer, DiscoveredSMBShare } from '../../types'
import type { MountConfig } from '../hooks/useMounts'
import { useI18n } from '../i18n'
import { buildDiscoveredShareOption } from '../ui/shareDiscoveryPresentation'
import type { MountFormDraft } from '../ui/mountFormHelpers'

interface ShareDiscoverySectionProps {
  servers: DiscoveredSMBServer[]
  selectedServer: string
  shares: DiscoveredSMBShare[]
  hasListedShares: boolean
  includeHidden: boolean
  discoveringServers: boolean
  listingShares: boolean
  showPassword: boolean
  formData: MountFormDraft
  mounts: MountConfig[]
  onServerChange: (server: string) => void
  onRefreshServers: () => void
  onFieldChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  onTogglePassword: () => void
  onIncludeHiddenChange: (checked: boolean) => void
  onListShares: () => void
  onSelectShare: (share: DiscoveredSMBShare) => void
  onChooseDirectory: () => void
}

const inputClass = 'glass-input w-full px-3 py-2 text-[13px] rounded-xl'

export default function ShareDiscoverySection({
  servers,
  selectedServer,
  shares,
  hasListedShares,
  includeHidden,
  discoveringServers,
  listingShares,
  showPassword,
  formData,
  mounts,
  onServerChange,
  onRefreshServers,
  onFieldChange,
  onTogglePassword,
  onIncludeHiddenChange,
  onListShares,
  onSelectShare,
  onChooseDirectory
}: ShareDiscoverySectionProps) {
  const { t } = useI18n()

  return (
    <div className="space-y-4">
      <section className="glass-group rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-gray-900 dark:text-white">
              {t.form.discoverServers}
            </h3>
            <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
              {t.form.discoveryHint}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshServers}
            disabled={discoveringServers}
            className="glass-btn-secondary rounded-full px-3 py-1 text-[12px] font-medium shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <svg className={`w-3.5 h-3.5 ${discoveringServers ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{discoveringServers ? t.form.discoveringServers : t.refresh}</span>
          </button>
        </div>

        {servers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/10 px-3 py-4 text-center text-[12px] text-gray-500 dark:border-white/10 dark:text-gray-400">
            {discoveringServers ? t.form.discoveringServers : t.form.noServers}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {servers.map(server => {
              const target = server.host ?? server.name
              const active = selectedServer === target
              return (
                <button
                  key={server.serviceName}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onServerChange(target)}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-black/[0.08] border-black/25 text-neutral-900 shadow-sm dark:bg-white/15 dark:border-white/30 dark:text-white'
                      : 'bg-white/55 border-black/[0.07] hover:bg-white/80 text-neutral-800 dark:bg-white/[0.05] dark:border-white/10 dark:hover:bg-white/10 dark:text-neutral-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center ${
                      active
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                        : 'bg-black/[0.06] text-neutral-500 dark:bg-white/10 dark:text-neutral-300'
                    }`}>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2" />
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate">{server.name}</div>
                      {server.host && server.host !== server.name && (
                        <div className="text-[11px] font-mono opacity-70 truncate">{server.host}</div>
                      )}
                    </div>
                  </div>
                  {active && (
                    <svg className="w-4 h-4 shrink-0 ink-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </section>

      <section className="glass-group rounded-2xl p-4 space-y-3">
        <p className="text-[12px] text-gray-500 dark:text-gray-400">{t.form.credentialsHint}</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-gray-700 mb-1 dark:text-gray-300">
              {t.form.username}
            </label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={onFieldChange}
              className={inputClass}
              placeholder={t.form.username}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-gray-700 mb-1 dark:text-gray-300">
              {t.form.password}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={formData.password}
                onChange={onFieldChange}
                className={`${inputClass} pr-9`}
                placeholder={t.form.password}
              />
              <button
                type="button"
                onClick={onTogglePassword}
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

        <div className="flex items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-[13px] text-gray-700 dark:text-gray-200 cursor-pointer">
            <input
              type="checkbox"
              checked={includeHidden}
              onChange={(event) => onIncludeHiddenChange(event.target.checked)}
              className="rounded border-neutral-400 accent-neutral-900 dark:accent-neutral-100"
            />
            {t.form.showHiddenShares}
          </label>
          <button
            type="button"
            onClick={onListShares}
            disabled={listingShares || !selectedServer}
            className="glass-btn-primary rounded-full px-3.5 py-1.5 text-[13px] font-medium disabled:opacity-45"
          >
            {listingShares ? t.form.listingShares : t.form.listShares}
          </button>
        </div>

        {hasListedShares && shares.length === 0 && (
          <div className="rounded-xl border border-dashed border-black/10 px-3 py-3 text-center text-[12px] text-gray-500 dark:border-white/10 dark:text-gray-400">
            {t.form.noSharesFound}
          </div>
        )}

        {shares.length > 0 && (
          <div className="rounded-xl border border-black/[0.08] overflow-hidden max-h-44 overflow-y-auto divide-y divide-black/[0.06] dark:border-white/10 dark:divide-white/[0.07]">
            {shares.map(share => {
              const option = buildDiscoveredShareOption({
                server: selectedServer,
                shareName: share.shareName,
                username: formData.username,
                savedMounts: mounts
              })
              const isSelected = formData.shareName === share.shareName && formData.server === selectedServer
              return (
                <button
                  key={share.shareName}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectShare(share)}
                  disabled={option.alreadySaved}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[13px] transition-colors disabled:opacity-45 ${
                    isSelected
                      ? 'bg-black/[0.08] text-neutral-900 dark:bg-white/15 dark:text-white'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="font-medium truncate">{share.shareName}</span>
                  {option.alreadySaved ? (
                    <span className="shrink-0 text-[11px] px-2 py-0.5 rounded-full bg-black/[0.05] text-neutral-500 dark:bg-white/10 dark:text-neutral-400">
                      {t.form.alreadySaved}
                    </span>
                  ) : isSelected ? (
                    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium ink-primary">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                      {t.form.selectedShare}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
        )}

        {formData.shareName && (
          <div className="space-y-3 rounded-xl bg-black/[0.03] p-3 border border-black/[0.06] dark:bg-white/[0.04] dark:border-white/[0.08]">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                  {t.form.displayName}
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={onFieldChange}
                  className={inputClass}
                  placeholder={t.form.name}
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                  {t.form.shareName}
                </label>
                <input
                  type="text"
                  name="shareName"
                  value={formData.shareName}
                  onChange={onFieldChange}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-gray-600 mb-1 dark:text-gray-300">
                {t.form.localMountPoint}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  name="mountPath"
                  value={formData.mountPath}
                  onChange={onFieldChange}
                  className={`min-w-0 flex-1 ${inputClass}`}
                />
                <button
                  type="button"
                  onClick={onChooseDirectory}
                  className="glass-btn-secondary rounded-xl px-3 py-2 text-[12px] font-medium shrink-0"
                >
                  {t.form.chooseMountPath}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
