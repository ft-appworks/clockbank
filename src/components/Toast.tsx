import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useHashRoute } from '../hooks/useHashRoute'
import { t } from '../i18n'

interface ToastOptions {
  message: string
  action?: { label: string; run: () => void }
  /** 0 = resta finché non viene chiuso o sostituito */
  durationMs?: number
  /** Torna visibile quando si chiudono gli altri messaggi. */
  pinned?: boolean
}
type Shown = ToastOptions & { id: number }

const ToastContext = createContext<(options: ToastOptions) => void>(() => {})
export const useToast = () => use(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Shown | null>(null)
  const [pinned, setPinned] = useState<Shown | null>(null)
  const nextId = useRef(0)
  const show = useCallback((options: ToastOptions) => {
    (options.pinned ? setPinned : setToast)({ ...options, id: nextId.current++ })
  }, [])
  const close = useCallback(() => setToast(null), [])

  useEffect(() => {
    if (!toast || toast.durationMs === 0) return
    const timer = setTimeout(close, toast.durationMs ?? 5000)
    return () => clearTimeout(timer)
  }, [toast, close])

  const route = useHashRoute()
  // Nello Storico resterebbe fisso sopra i pulsanti in alto.
  const shown = toast ?? (route === 'storico' ? null : pinned)
  return (
    <ToastContext value={show}>
      {children}
      {/* Fisso è solo l'avviso, non il contenitore: Safari tinge la fascia in alto finché ne trova uno. */}
      <div aria-live="polite">
        {shown && (
          <div
            key={shown.id}
            className="toast-in fixed inset-x-4 top-[max(0.5rem,env(safe-area-inset-top))] z-20 mx-auto flex min-h-13 max-w-md items-center justify-between gap-3 rounded-2xl bg-ink py-1.5 pr-2 pl-4 text-[0.95rem] text-bg shadow-lg"
          >
            <span className="py-2">{shown.message}</span>
            <button
              type="button"
              className="min-h-11 shrink-0 rounded-xl px-3 font-semibold underline underline-offset-4"
              onClick={() => {
                shown.action?.run()
                close()
              }}
            >
              {shown.action?.label ?? t.common.close}
            </button>
          </div>
        )}
      </div>
    </ToastContext>
  )
}
