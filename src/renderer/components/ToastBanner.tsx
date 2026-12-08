export interface ToastMessage {
  id: number
  tone: 'success' | 'error' | 'info'
  text: string
}

interface ToastBannerProps {
  toast: ToastMessage | null
  closeLabel: string
  onDismiss: () => void
}

const dotStyles: Record<ToastMessage['tone'], string> = {
  success: 'bg-emerald-500 text-white',
  error: 'bg-red-500 text-white',
  info: 'bg-neutral-800 text-white dark:bg-neutral-100 dark:text-neutral-900'
}

export default function ToastBanner({ toast, closeLabel, onDismiss }: ToastBannerProps) {
  if (!toast) return null

  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[88vw] animate-glass-toast"
    >
      <div className="glass-sheet rounded-full flex items-center gap-2.5 pl-2.5 pr-3 py-2 text-[13px] text-gray-900 dark:text-gray-50">
        <span className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center ${dotStyles[toast.tone]}`}>
          {toast.tone === 'success' ? (
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.8} d="M5 13l4 4L19 7" />
            </svg>
          ) : toast.tone === 'error' ? (
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.8} d="M12 8v4m0 4h.01" />
            </svg>
          ) : (
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} d="M13 16h-1v-4h-1m1-4h.01" />
            </svg>
          )}
        </span>
        <span className="leading-snug truncate max-w-md">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={closeLabel}
          className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-black/5 transition-colors dark:text-gray-400 dark:hover:text-white dark:hover:bg-white/10"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  )
}
