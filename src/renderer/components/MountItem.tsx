import { useEffect, useRef, useState } from 'react'
import { MountConfig, MountStatus } from '../hooks/useMounts'
import { useI18n } from '../i18n'
import { getPrimaryMountAction, formatErrorSummary } from '../ui/mountPresentation'
import MountErrorDetails from './MountErrorDetails'
import {
  BoltIcon,
  CheckIcon,
  CopyIcon,
  DriveIcon,
  EditIcon,
  EjectIcon,
  FolderIcon,
  GlobeIcon,
  MoreIcon,
  RefreshIcon,
  TrashIcon
} from './Icons'

interface MountItemProps {
  mount: MountConfig
  status?: MountStatus
  isMenuOpen: boolean
  onToggleMenu: () => void
  onCloseMenu: () => void
  onMount: (id: string) => Promise<void>
  onUnmount: (id: string) => Promise<void>
  onRetry: (id: string) => Promise<void>
  onEdit: (mount: MountConfig) => void
  onOpenInFinder: (mount: MountConfig) => Promise<void>
  onCopyPath: (mountPath: string) => Promise<void>
  onDelete: (mount: MountConfig) => void
}

const statusVisuals = {
  mounted: {
    tile: 'bg-gradient-to-b from-emerald-400/25 to-emerald-600/15 border-emerald-500/30 text-emerald-600 dark:from-emerald-400/25 dark:to-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-300',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    pill: 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/20 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/20'
  },
  disconnected: {
    tile: 'bg-gradient-to-b from-black/[0.06] to-black/[0.03] border-black/[0.08] ink-secondary dark:from-white/10 dark:to-white/[0.04] dark:border-white/15',
    dot: 'bg-gray-400 dark:bg-gray-500',
    pill: 'bg-black/[0.06] ink-secondary border border-black/[0.06] dark:bg-white/10 dark:border-white/10'
  },
  pending: {
    tile: 'bg-gradient-to-b from-amber-400/25 to-amber-600/15 border-amber-500/30 text-amber-600 dark:from-amber-400/25 dark:to-amber-500/10 dark:border-amber-400/30 dark:text-amber-300',
    dot: 'bg-amber-500 animate-pulse',
    pill: 'bg-amber-500/15 text-amber-800 border border-amber-500/25 dark:bg-amber-400/20 dark:text-amber-300 dark:border-amber-400/25'
  },
  error: {
    tile: 'bg-gradient-to-b from-red-400/25 to-red-600/15 border-red-500/30 text-red-600 dark:from-red-400/25 dark:to-red-500/10 dark:border-red-400/30 dark:text-red-300',
    dot: 'bg-red-500 dark:bg-red-400',
    pill: 'bg-red-500/15 text-red-700 border border-red-500/25 dark:bg-red-500/20 dark:text-red-300 dark:border-red-400/25'
  }
}

export default function MountItem({
  mount,
  status,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onMount,
  onUnmount,
  onRetry,
  onEdit,
  onOpenInFinder,
  onCopyPath,
  onDelete
}: MountItemProps) {
  const { t } = useI18n()
  const [isOperating, setIsOperating] = useState(false)
  const [copied, setCopied] = useState(false)
  const menuContainerRef = useRef<HTMLDivElement | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const currentStatus = status?.status || 'disconnected'
  const primaryAction = getPrimaryMountAction(currentStatus)
  const visual = statusVisuals[currentStatus]

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!isMenuOpen) return undefined

    const handlePointerDown = (event: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        onCloseMenu()
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCloseMenu()
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen, onCloseMenu])

  const runOperation = async (operation: () => Promise<void>) => {
    setIsOperating(true)
    try {
      await operation()
    } finally {
      setIsOperating(false)
    }
  }

  const handleCopyPath = async () => {
    onCloseMenu()
    await onCopyPath(mount.mountPath)
    setCopied(true)
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false)
      copyTimerRef.current = null
    }, 1500)
  }

  const renderPrimaryAction = () => {
    if (primaryAction === 'openInFinder') {
      return (
        <button
          type="button"
          onClick={() => void runOperation(() => onOpenInFinder(mount))}
          disabled={isOperating}
          className="glass-btn-primary rounded-full px-3.5 py-1.5 text-[12.5px] font-medium disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <FolderIcon size={14} />
          <span>{isOperating ? '...' : t.actions.openInFinder}</span>
        </button>
      )
    }

    if (primaryAction === 'retry') {
      return (
        <button
          type="button"
          onClick={() => void runOperation(() => onRetry(mount.id))}
          disabled={isOperating}
          className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium bg-amber-500/20 hover:bg-amber-500/25 text-amber-800 border border-amber-500/30 transition-all active:scale-[0.97] disabled:opacity-50 dark:bg-amber-400/20 dark:hover:bg-amber-400/30 dark:text-amber-200 inline-flex items-center gap-1.5"
        >
          <RefreshIcon size={14} />
          <span>{isOperating ? '...' : t.actions.retry}</span>
        </button>
      )
    }

    return (
      <button
        type="button"
        onClick={() => void runOperation(() => onMount(mount.id))}
        disabled={isOperating || currentStatus === 'pending'}
        className="glass-btn-primary rounded-full px-3.5 py-1.5 text-[12.5px] font-medium disabled:opacity-50 inline-flex items-center gap-1.5"
      >
        <BoltIcon size={14} />
        <span>{isOperating ? '...' : t.actions.mount}</span>
      </button>
    )
  }

  return (
    <article className={`glass-card rounded-[18px] p-3.5 relative ${isMenuOpen ? 'z-30' : 'z-0 hover:z-20'}`}>
      {/* Upper header row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`relative w-11 h-11 rounded-[13px] border shrink-0 flex items-center justify-center shadow-inner ${visual.tile}`}>
            <DriveIcon size={21} />
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white/95 dark:ring-[#272727] ${visual.dot}`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-semibold text-[15px] leading-snug tracking-[-0.015em] ink-primary truncate">
                {mount.name}
              </h3>
              <span className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full ${visual.pill}`}>
                {t.status[currentStatus]}
              </span>
            </div>
            <div className="mt-0.5 text-[12px] ink-secondary truncate">
              {mount.server} · {mount.username}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {renderPrimaryAction()}

          {currentStatus === 'mounted' && (
            <button
              type="button"
              onClick={() => void runOperation(() => onUnmount(mount.id))}
              disabled={isOperating}
              className="glass-btn-secondary w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-50"
              title={t.actions.unmount}
              aria-label={t.actions.unmount}
            >
              <EjectIcon size={14} />
            </button>
          )}

          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              onClick={onToggleMenu}
              aria-expanded={isMenuOpen}
              aria-haspopup="menu"
              className="glass-btn-secondary w-8 h-8 rounded-full flex items-center justify-center ink-secondary"
              title={t.actions.more}
              aria-label={t.actions.more}
            >
              <MoreIcon size={15} />
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                className="glass-sheet animate-glass-pop absolute right-0 mt-2 w-44 rounded-2xl p-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCloseMenu()
                    onEdit(mount)
                  }}
                  className="w-full px-3 py-2 text-[13px] text-left rounded-xl ink-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 transition-colors"
                >
                  <EditIcon size={14} className="opacity-75" />
                  <span>{t.edit}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleCopyPath()}
                  className="w-full px-3 py-2 text-[13px] text-left rounded-xl ink-primary hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center gap-2 transition-colors"
                >
                  <CopyIcon size={14} className="opacity-75" />
                  <span>{t.actions.copyPath}</span>
                </button>
                <div className="my-1 border-t glass-divider" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCloseMenu()
                    onDelete(mount)
                  }}
                  className="w-full px-3 py-2 text-[13px] text-left rounded-xl text-red-600 hover:bg-red-500/15 dark:text-red-400 dark:hover:bg-red-500/20 flex items-center gap-2 transition-colors"
                >
                  <TrashIcon size={14} />
                  <span>{t.delete}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lower inset metadata bar: fixed-track columns keep network/local paths vertically aligned across cards */}
      <div className="mt-3 glass-subsurface rounded-[12px] px-3 py-2 grid grid-cols-[minmax(0,155px)_minmax(0,195px)_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 text-[12px] ink-secondary">
        <div className="relative group/net min-w-0 flex items-center gap-1.5">
          <GlobeIcon size={13} className="ink-tertiary shrink-0" />
          <span
            className="font-mono text-[11.5px] truncate block min-w-0"
            title={`smb://${mount.server}/${mount.shareName}`}
          >
            {mount.server}/{mount.shareName}
          </span>
          <div
            role="tooltip"
            className="glass-sheet pointer-events-none opacity-0 group-hover/net:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 z-40 max-w-[360px] px-2.5 py-1.5 rounded-xl font-mono text-[11px] ink-primary break-all whitespace-normal"
          >
            smb://{mount.server}/{mount.shareName}
          </div>
        </div>

        <div className="relative group/local min-w-0 flex items-center gap-1.5">
          <FolderIcon size={13} className="ink-tertiary shrink-0" />
          <span
            className="font-mono text-[11.5px] truncate block min-w-0 flex-1"
            title={mount.mountPath}
          >
            {mount.mountPath}
          </span>
          <button
            type="button"
            onClick={() => void handleCopyPath()}
            title={copied ? t.actions.pathCopied : t.actions.copyPath}
            aria-label={t.actions.copyPath}
            className="p-0.5 rounded-md ink-tertiary hover:ink-primary hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors shrink-0"
          >
            {copied ? <CheckIcon size={13} className="text-emerald-500" /> : <CopyIcon size={13} />}
          </button>
          <div
            role="tooltip"
            className="glass-sheet pointer-events-none opacity-0 group-hover/local:opacity-100 transition-opacity duration-150 absolute left-0 bottom-full mb-1.5 z-40 max-w-[380px] px-2.5 py-1.5 rounded-xl font-mono text-[11px] ink-primary break-all whitespace-normal"
          >
            {mount.mountPath}
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 flex-wrap min-w-0">
          {mount.autoMount && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/[0.06] border border-black/[0.06] ink-secondary dark:bg-white/10 dark:border-white/10 whitespace-nowrap">
              {t.form.autoMount}
            </span>
          )}
          {mount.autoRetry && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/[0.08] border border-black/15 text-neutral-800 dark:bg-white/15 dark:border-white/20 dark:text-neutral-100 whitespace-nowrap">
              {t.form.autoRetry}
            </span>
          )}
          {!mount.hasPassword && (
            <button
              type="button"
              onClick={() => onEdit(mount)}
              title={t.actions.missingPasswordHint}
              className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/25 text-amber-800 hover:bg-amber-500/25 transition-colors dark:bg-amber-400/20 dark:border-amber-400/25 dark:text-amber-200 whitespace-nowrap"
            >
              {t.actions.missingPasswordBadge}
            </button>
          )}
        </div>
      </div>

      {status?.errorMessage && (
        <div className="mt-2 px-0.5 text-[12px] text-red-600 truncate dark:text-red-300">
          {formatErrorSummary(status.errorMessage)}
        </div>
      )}

      {status?.status === 'error' && <MountErrorDetails status={status} />}
    </article>
  )
}
