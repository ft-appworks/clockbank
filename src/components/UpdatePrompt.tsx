import { createContext, use, type ReactNode } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

const CHECK_EVERY_MS = 60 * 60_000

const UpdateContext = createContext<(() => void) | null>(null)
/** Installa la versione nuova, già scaricata; null se non ce n'è una. */
export const useUpdate = () => use(UpdateContext)

/** L'app si aggiorna solo quando lo decidi tu, mai nel mezzo di una timbratura. */
export function UpdateProvider({ children }: { children: ReactNode }) {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update().catch(() => {}), CHECK_EVERY_MS)
    },
  })
  const install = async () => {
    const registration = await navigator.serviceWorker.getRegistration()
    // Alla prima apertura la versione nuova non resta in attesa: è già attiva e basta ricaricare.
    if (registration?.waiting) await updateServiceWorker(true)
    else location.reload()
  }
  return <UpdateContext value={needRefresh ? () => void install() : null}>{children}</UpdateContext>
}
