import { useEffect, useRef, useState } from 'react'

interface ConfirmDialogProps {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  destructive?: boolean
  checkboxLabel?: string
  defaultCheckboxChecked?: boolean
  busy?: boolean
  onConfirm: (checkboxChecked: boolean) => void | Promise<void>
  onCancel: () => void
}

export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  checkboxLabel,
  defaultCheckboxChecked = false,
  busy = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const [checked, setChecked] = useState(defaultCheckboxChecked)
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    cancelButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.stopPropagation()
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus?.()
    }
  }, [busy, onCancel])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-sm p-4 dark:bg-black/55"
      onClick={() => {
        if (!busy) onCancel()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="glass-sheet animate-glass-pop w-full max-w-sm rounded-[24px] overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-4">
          <h2 id="confirm-dialog-title" className="text-[16px] font-semibold tracking-[-0.015em] text-gray-900 dark:text-white">
            {title}
          </h2>
          <p className="mt-2 text-[13px] leading-5 text-gray-600 dark:text-gray-300">
            {message}
          </p>

          {checkboxLabel && (
            <label className="mt-4 flex items-center gap-2.5 rounded-xl bg-black/[0.04] px-3 py-2.5 text-[13px] text-gray-800 dark:bg-white/[0.06] dark:text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={checked}
                disabled={busy}
                onChange={(event) => setChecked(event.target.checked)}
                className="rounded border-neutral-400 accent-neutral-900 dark:accent-neutral-100"
              />
              <span>{checkboxLabel}</span>
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-black/[0.07] px-5 py-3.5 dark:border-white/10">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="glass-btn-secondary rounded-full px-4 py-1.5 text-[13px] font-medium disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm(checked)}
            className={`rounded-full px-4 py-1.5 text-[13px] font-medium disabled:opacity-50 ${
              destructive ? 'glass-btn-danger' : 'glass-btn-primary'
            }`}
          >
            {busy ? '...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
