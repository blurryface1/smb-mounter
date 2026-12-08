import { useI18n } from '../i18n'
import { AlertIcon, CheckCircleIcon } from './Icons'

interface StatusStripProps {
  total: number
  mounted: number
  errors: number
  unmountedCount: number
  batchOperating: boolean
  onInspectErrors: () => void
  onMountAll: () => void
  onUnmountAll: () => void
}

export default function StatusStrip({
  total,
  mounted,
  errors,
  unmountedCount,
  batchOperating,
  onInspectErrors,
  onMountAll,
  onUnmountAll
}: StatusStripProps) {
  const { t } = useI18n()

  if (total === 0) return null

  const ratio = Math.round((mounted / total) * 100)

  return (
    <div className="glass-card rounded-[16px] px-3.5 py-2.5 mb-3.5 flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`shrink-0 ${errors > 0 ? 'text-red-500' : mounted === total ? 'text-emerald-500' : 'text-blue-500'}`}>
            {errors > 0 ? <AlertIcon size={16} /> : <CheckCircleIcon size={16} />}
          </span>
          <span className="text-[13px] font-semibold ink-primary whitespace-nowrap">
            {t.summary.mountedFraction
              .replace('{mounted}', String(mounted))
              .replace('{total}', String(total))}
          </span>
        </div>

        <div className="w-20 h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.1] overflow-hidden shrink-0 hidden sm:block">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              errors > 0 ? 'bg-amber-500' : 'bg-emerald-500'
            }`}
            style={{ width: `${ratio}%` }}
          />
        </div>

        {errors > 0 ? (
          <button
            type="button"
            onClick={onInspectErrors}
            className="rounded-full px-2.5 py-0.5 text-[11.5px] font-medium bg-red-500/14 text-red-700 hover:bg-red-500/22 transition-colors dark:bg-red-500/20 dark:text-red-300 dark:hover:bg-red-500/30"
          >
            {t.summary.errors.replace('{count}', String(errors))}
          </button>
        ) : mounted === total ? (
          <span className="text-[12px] ink-tertiary hidden sm:inline">
            {t.summary.allHealthy}
          </span>
        ) : null}
      </div>

      {total >= 2 && (unmountedCount > 0 || mounted > 0) && (
        <div className="flex items-center gap-1.5 shrink-0">
          {unmountedCount > 0 && (
            <button
              type="button"
              onClick={onMountAll}
              disabled={batchOperating}
              className="glass-btn-secondary rounded-full px-3 py-1 text-[12px] font-medium disabled:opacity-50"
            >
              {t.actions.mountAll}
            </button>
          )}
          {mounted > 0 && (
            <button
              type="button"
              onClick={onUnmountAll}
              disabled={batchOperating}
              className="glass-btn-secondary rounded-full px-3 py-1 text-[12px] font-medium disabled:opacity-50"
            >
              {t.actions.unmountAll}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
