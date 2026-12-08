import { useI18n } from '../i18n'
import type { ServerGroupSummary, ShareNavigationView } from '../ui/mountPresentation'
import { AlertIcon, CheckCircleIcon, LayersIcon, ServerIcon, SettingsIcon } from './Icons'
import windowIcon from '../assets/windowIcon.png'

interface SidebarProps {
  activeView: ShareNavigationView
  totalCount: number
  mountedCount: number
  attentionCount: number
  errorCount: number
  serverGroups: ServerGroupSummary[]
  checkInterval: number
  disabled?: boolean
  onSelectView: (view: ShareNavigationView) => void
}

function isSameView(a: ShareNavigationView, b: ShareNavigationView): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'server' && b.kind === 'server') {
    return a.serverKey === b.serverKey
  }
  return true
}

export default function Sidebar({
  activeView,
  totalCount,
  mountedCount,
  attentionCount,
  errorCount,
  serverGroups,
  checkInterval,
  disabled = false,
  onSelectView
}: SidebarProps) {
  const { t } = useI18n()

  const renderNavButton = (
    view: ShareNavigationView,
    label: string,
    icon: React.ReactNode,
    badge?: { count: number; tone?: 'neutral' | 'error' }
  ) => {
    const active = isSameView(activeView, view)
    return (
      <button
        type="button"
        disabled={disabled}
        aria-current={active ? 'page' : undefined}
        onClick={() => onSelectView(view)}
        className={`app-no-drag w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[11px] text-[13px] font-medium text-left disabled:opacity-50 ${
          active ? 'glass-nav-item-active' : 'glass-nav-item'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0 opacity-90">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        {badge && badge.count > 0 && (
          <span
            className={`shrink-0 min-w-[20px] px-1.5 py-0.5 text-center rounded-full text-[11px] font-semibold leading-none ${
              badge.tone === 'error'
                ? 'bg-red-500/18 text-red-600 dark:bg-red-500/24 dark:text-red-300'
                : active
                  ? 'bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-200'
                  : 'bg-black/[0.06] ink-tertiary dark:bg-white/[0.08]'
            }`}
          >
            {badge.count}
          </span>
        )}
      </button>
    )
  }

  return (
    <aside className="w-[206px] shrink-0 p-2.5 pr-0 flex flex-col relative z-20">
      <div className="glass-sidebar rounded-[20px] flex-1 flex flex-col overflow-hidden">
        {/* Top traffic-light safe drag zone (aligned to trafficLightPosition {x:22, y:22}) */}
        <div className="app-drag-region h-[40px] shrink-0" />

        <div className="app-drag-region px-3.5 pb-3 flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-[9px] glass-pill flex items-center justify-center shrink-0 overflow-hidden">
            <img src={windowIcon} alt="" className="w-5 h-5" draggable={false} />
          </div>
          <span className="text-[14px] font-semibold tracking-[-0.015em] ink-primary truncate">
            {t.appName}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-4">
          <div className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[11px] font-semibold ink-tertiary">
              {t.sidebar.views}
            </div>
            {renderNavButton(
              { kind: 'all' },
              t.sidebar.allShares,
              <LayersIcon size={15} />,
              { count: totalCount }
            )}
            {renderNavButton(
              { kind: 'mounted' },
              t.sidebar.mountedShares,
              <CheckCircleIcon size={15} />,
              { count: mountedCount }
            )}
            {renderNavButton(
              { kind: 'attention' },
              t.sidebar.attentionShares,
              <AlertIcon size={15} />,
              { count: attentionCount, tone: errorCount > 0 ? 'error' : 'neutral' }
            )}
          </div>

          {serverGroups.length > 0 && (
            <div className="space-y-0.5">
              <div className="px-2.5 pb-1 text-[11px] font-semibold ink-tertiary">
                {t.sidebar.servers}
              </div>
              {serverGroups.map(group => {
                const dotClass = group.errors > 0
                  ? 'bg-red-500'
                  : group.mounted === group.total
                    ? 'bg-emerald-500'
                    : group.mounted > 0
                      ? 'bg-amber-500'
                      : 'bg-gray-400 dark:bg-gray-500'
                return (
                  <div key={group.serverKey}>
                    {renderNavButton(
                      { kind: 'server', serverKey: group.serverKey, label: group.label },
                      group.label,
                      <span className="relative flex items-center justify-center">
                        <ServerIcon size={15} />
                        <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-white/80 dark:ring-black/70 ${dotClass}`} />
                      </span>,
                      { count: group.total, tone: group.errors > 0 ? 'error' : 'neutral' }
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </nav>

        <div className="border-t glass-divider p-2.5 space-y-2 shrink-0">
          {renderNavButton(
            { kind: 'settings' },
            t.settingsPage.title,
            <SettingsIcon size={15} />
          )}
          <div className="px-2.5 pb-0.5 flex items-center gap-1.5 text-[11px] ink-tertiary">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80 shrink-0" />
            <span className="truncate">
              {t.summary.monitorInterval.replace('{seconds}', String(checkInterval))}
            </span>
          </div>
        </div>
      </div>
    </aside>
  )
}
