import type { MountStatus } from '../hooks/useMounts'
import { useI18n } from '../i18n'
import { getMountErrorGuidance, redactMountErrorDetails } from '../ui/mountPresentation'

interface MountErrorDetailsProps {
  status: MountStatus
}

function formatDuration(durationMs: number): string {
  return `${Math.max(0, Math.round(durationMs))} ms`
}

export default function MountErrorDetails({ status }: MountErrorDetailsProps) {
  const { t } = useI18n()
  const guidance = getMountErrorGuidance(status.errorCategory, t.mountDiagnostics)
  const diagnostics = status.diagnostics
  const hasDetails = Boolean(status.errorMessage || diagnostics)
  const probe = diagnostics?.networkProbe

  return (
    <div className="mt-2.5 rounded-2xl border border-red-500/20 bg-red-500/[0.08] px-3 py-2.5 text-xs dark:border-red-400/20 dark:bg-red-500/[0.12]">
      <p className="font-semibold text-red-800 dark:text-red-200">
        {t.mountDiagnostics.errorType}: {guidance.categoryLabel}
      </p>
      <p className="mt-0.5 leading-5 text-red-700/90 dark:text-red-200/90">{guidance.recommendation}</p>
      {status.retryable && (
        <p className="mt-1 text-red-700/90 dark:text-red-200/90">{t.mountDiagnostics.retrySuggested}</p>
      )}

      {hasDetails && (
        <details className="mt-2 text-gray-700 dark:text-gray-200">
          <summary className="cursor-pointer select-none font-medium text-red-700 hover:underline dark:text-red-300">
            {t.mountDiagnostics.showDetails}
          </summary>
          <dl className="mt-2 space-y-1.5 border-t border-red-500/15 pt-2 dark:border-red-400/15">
            {status.errorMessage && (
              <div>
                <dt className="font-medium text-gray-800 dark:text-gray-100">{t.mountDiagnostics.originalError}</dt>
                <dd className="mt-0.5 font-mono text-[11px] whitespace-pre-wrap break-all text-gray-600 dark:text-gray-300">
                  {redactMountErrorDetails(status.errorMessage)}
                </dd>
              </div>
            )}
            {diagnostics && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px]">
                <div><dt className="inline font-sans font-medium">{t.mountDiagnostics.stage}: </dt><dd className="inline">{diagnostics.stage}</dd></div>
                <div><dt className="inline font-sans font-medium">{t.mountDiagnostics.duration}: </dt><dd className="inline">{formatDuration(diagnostics.durationMs)}</dd></div>
                <div><dt className="inline font-sans font-medium">{t.mountDiagnostics.exitStatus}: </dt><dd className="inline">{(diagnostics.signal || diagnostics.exitCode) ?? t.mountDiagnostics.notAvailable}</dd></div>
                <div className="truncate"><dt className="inline font-sans font-medium">{t.mountDiagnostics.attemptId}: </dt><dd className="inline break-all">{diagnostics.attemptId}</dd></div>
              </div>
            )}
            {probe && (
              <div>
                <dt className="font-medium text-gray-800 dark:text-gray-100">{t.mountDiagnostics.networkProbe}</dt>
                <dd className="mt-0.5 leading-5 text-gray-600 dark:text-gray-300">
                  {probe.attempted
                    ? probe.reachable
                      ? t.mountDiagnostics.networkReachable
                      : t.mountDiagnostics.networkUnreachable
                    : t.mountDiagnostics.networkNotAttempted}
                  {probe.attempted && ` (${formatDuration(probe.durationMs)})`}
                  {probe.error && ` ${redactMountErrorDetails(probe.error)}`}
                </dd>
              </div>
            )}
          </dl>
        </details>
      )}
    </div>
  )
}
