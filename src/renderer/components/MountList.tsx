import { useState } from 'react'
import { MountConfig, MountStatus } from '../hooks/useMounts'
import MountItem from './MountItem'
import { useI18n } from '../i18n'
import { DriveIcon, ImportIcon, PlusIcon } from './Icons'

interface MountListProps {
  mounts: MountConfig[]
  totalMountCount: number
  statuses: Map<string, MountStatus>
  loading: boolean
  onAddNew: () => void
  onOpenImport: () => void
  onShowAll: () => void
  onMount: (id: string) => Promise<void>
  onUnmount: (id: string) => Promise<void>
  onRetry: (id: string) => Promise<void>
  onEdit: (mount: MountConfig) => void
  onOpenInFinder: (mount: MountConfig) => Promise<void>
  onCopyPath: (mountPath: string) => Promise<void>
  onDelete: (mount: MountConfig) => void
}

export default function MountList({
  mounts,
  totalMountCount,
  statuses,
  loading,
  onAddNew,
  onOpenImport,
  onShowAll,
  onMount,
  onUnmount,
  onRetry,
  onEdit,
  onOpenInFinder,
  onCopyPath,
  onDelete
}: MountListProps) {
  const { t } = useI18n()
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-7 h-7 rounded-full border-2 border-neutral-400/25 border-t-neutral-700 dark:border-white/20 dark:border-t-white animate-spin" />
      </div>
    )
  }

  if (totalMountCount === 0) {
    return (
      <div className="glass-card rounded-[22px] text-center py-14 px-8 mt-2">
        <div className="mx-auto w-14 h-14 rounded-[16px] bg-black/[0.06] border border-black/10 flex items-center justify-center ink-primary dark:bg-white/10 dark:border-white/15 shadow-inner">
          <DriveIcon size={26} />
        </div>
        <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] ink-primary">
          {t.list.emptyTitle}
        </h3>
        <p className="mt-1.5 text-[13px] leading-5 ink-secondary max-w-sm mx-auto">
          {t.list.emptyHint}
        </p>
        <div className="mt-6 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onAddNew}
            className="glass-btn-primary rounded-full inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium"
          >
            <PlusIcon size={14} />
            <span>{t.add}</span>
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="glass-btn-secondary rounded-full inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium"
          >
            <ImportIcon size={14} />
            <span>{t.import.title}</span>
          </button>
        </div>
      </div>
    )
  }

  if (mounts.length === 0) {
    return (
      <div className="glass-card rounded-[20px] text-center py-12 px-6">
        <h3 className="text-[15px] font-semibold ink-primary">
          {t.sidebar.filteredEmptyTitle}
        </h3>
        <p className="mt-1 text-[13px] ink-secondary">
          {t.sidebar.filteredEmptyHint}
        </p>
        <button
          type="button"
          onClick={onShowAll}
          className="mt-4 glass-btn-secondary rounded-full px-4 py-1.5 text-[13px] font-medium"
        >
          {t.sidebar.showAllShares}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3 pb-8">
      {mounts.map(mount => (
        <MountItem
          key={mount.id}
          mount={mount}
          status={statuses.get(mount.id)}
          isMenuOpen={openMenuId === mount.id}
          onToggleMenu={() => setOpenMenuId(prev => (prev === mount.id ? null : mount.id))}
          onCloseMenu={() => setOpenMenuId(null)}
          onMount={onMount}
          onUnmount={onUnmount}
          onRetry={onRetry}
          onEdit={onEdit}
          onOpenInFinder={onOpenInFinder}
          onCopyPath={onCopyPath}
          onDelete={onDelete}
        />
      ))}
    </div>
  )
}
