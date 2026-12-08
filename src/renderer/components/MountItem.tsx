import { useEffect, useRef, useState } from 'react'
import { MountConfig, MountStatus } from '../hooks/useMounts'
import { useI18n } from '../i18n'
import { getPrimaryMountAction, formatErrorSummary, truncatePath } from '../ui/mountPresentation'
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
    tile: 'bg-gradient-to-b from-emerald-400/25 to-emerald-600/14 border-emerald-500/30 text-emerald-600 dark:from-emerald-400/24 dark:to-emerald-500/10 dark:border-emerald-400/28 dark:text-emerald-300',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
    pill: 'bg-emerald-500/14 text-emerald-700 dark:bg-emerald-400/16 dark:text-emerald-300'
  },
  disconnected: {
    tile: 'bg-gradient-to-b from-black/[0.06] to-black/[0.03] border-black/[0.08] ink-secondary dark:from-white/12 dark:to-white/[0.04] dark:border-white/14',
    dot: 'bg-gray-400 dark:bg-gray-500',
    pill: 'bg-black/[0.06] ink-secondary dark:bg-white/10'
  },
  pending: {
    tile: 'bg-gradient-to-b from-amber-400/25 to-amber-600/14 border-amber-500/30 text-amber-600 dark:from-amber-400/24 dark:to-amber-500/10 dark:border-amber-400/28 dark:text-amber-300',
    dot: 'bg-amber-500 animate-pulse',
    pill: 'bg-amber-500/16 text-amber-800 dark:bg-amber-400/18 dark:text-amber-300'
  },
  error: {
    tile: 'bg-gradient-to-b from-red-400/25 to-red-600/14 border-red-500/30 text-red-600 dark:from-red-400/24 dark:to-red-500/10 dark:border-red-400/28 dark:text-red-300',
    dot: 'bg-red-500 dark:bg-red-400',
    pill: 'bg-red-500/16 text-red-700 dark:bg-red-500/22 dark:text-red-300'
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
          className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium bg-amber-500/18 hover:bg-amber-500/26 text-amber-800 border border-amber-500/30 transition-all active:scale-[0.97] disabled:opacity-50 dark:bg-amber-400/20 dark:hover:bg-amber-400/28 dark:text-amber-200 inline-flex items-center gap-1.5"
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
    <article className={`glass-card rounded-[18px] p-3.5 relative ${isMenuOpen ? 'z-30' : 'z-0'}`}>
      {/* Upper header row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`relative w-11 h-11 rounded-[13px] border shrink-0 flex items-center justify-center shadow-inner ${visual.tile}`}>
            <DriveIcon size={21} />
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white/95 dark:ring-[#24242a] ${visual.dot}`}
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
                  className="w-full px-3 py-2 text-[13px] text-left rounded-xl text-red-600 hover:bg-red-500/12 dark:text-red-400 dark:hover:bg-red-500/18 flex items-center gap-2 transition-colors"
                >
                  <TrashIcon size={14} />
                  <span>{t.delete}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lower inset metadata bar */}
      <div className="mt-3 glass-subsurface rounded-[12px] px-3 py-2 flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center flex-wrap gap-x-3.5 gap-y-1 min-w-0 text-[12px] ink-secondary">
          <span
            className="inline-flex items-center gap-1.5 min-w-0 max-w-full"
            title={`smb://${mount.server}/${mount.shareName}`}
          >
            <GlobeIcon size={13} className="ink-tertiary shrink-0" />
            <span className="font-mono text-[11.5px] truncate">
              {mount.server}/{mount.shareName}
            </span>
          </span>

          <span
            className="inline-flex items-center gap-1.5 min-w-0 max-w-full"
            title={mount.mountPath}
          >
            <FolderIcon size={13} className="ink-tertiary shrink-0" />
            <span className="font-mono text-[11.5px] truncate">
              {truncatePath(mount.mountPath)}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyPath()}
              title={copied ? t.actions.pathCopied : t.actions.copyPath}
              aria-label={t.actions.copyPath}
              className="p-0.5 rounded-md ink-tertiary hover:ink-primary hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors"
            >
              {copied ? <CheckIcon size={13} className="text-emerald-500" /> : <CopyIcon size={13} />}
            </button>
          </span>
        </div>

        {(mount.autoMount || mount.autoRetry || !mount.hasPassword) && (
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {mount.autoMount && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/[0.055] ink-secondary dark:bg-white/[0.08]">
                {t.form.autoMount}
              </span>
            )}
            {mount.autoRetry && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/12 text-blue-700 dark:bg-blue-400/16 dark:text-blue-300">
                {t.form.autoRetry}
              </span>
            )}
            {!mount.hasPassword && (
              <button
                type="button"
                onClick={() => onEdit(mount)}
                title={t.actions.missingPasswordHint}
                className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/16 text-amber-800 hover:bg-amber-500/24 transition-colors dark:bg-amber-400/18 dark:text-amber-200"
              >
                {t.actions.missingPasswordBadge}
              </button>
            )}
          </div>
        )}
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
