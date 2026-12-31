import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { t } from '../i18n'

interface ToastOptions {
  message: string
  action?: { label: string; run: () => void }
  /** 0 = resta finché non viene chiuso o sostituito */
  durationMs?: number
}

const ToastContext = createContext<(options: ToastOptions) => void>(() => {})
export const useToast = () => use(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null)
  const nextId = useRef(0)
  const show = useCallback((options: ToastOptions) => setToast({ ...options, id: nextId.current++ }), [])
  const close = useCallback(() => setToast(null), [])

  useEffect(() => {
    if (!toast || toast.durationMs === 0) return
    const timer = setTimeout(close, toast.durationMs ?? 5000)
    return () => clearTimeout(timer)
  }, [toast, close])

  return (
    <ToastContext value={useMemo(() => show, [show])}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-20 flex justify-center px-4"
      >
        {toast && (
          <div
            key={toast.id}
            className="toast-in pointer-events-auto flex min-h-13 w-full max-w-md items-center justify-between gap-3 rounded-2xl bg-ink py-1.5 pr-2 pl-4 text-[0.95rem] text-bg shadow-lg"
          >
            <span className="py-2">{toast.message}</span>
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-xl px-3 font-semibold underline underline-offset-4"
              onClick={() => {
                toast.action?.run()
                close()
              }}
            >
              {toast.action?.label ?? t.common.close}
            </button>
          </div>
        )}
      </div>
    </ToastContext>
  )
}
