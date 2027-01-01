import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '../i18n'
import { useToast } from './Toast'

const CHECK_EVERY_MS = 60 * 60_000

/** L'app si aggiorna solo quando lo decidi tu, mai nel mezzo di una timbratura. */
export function UpdatePrompt() {
  const toast = useToast()
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update().catch(() => {}), CHECK_EVERY_MS)
    },
  })
  useEffect(() => {
    if (!needRefresh) return
    toast({
      message: t.update.available,
      pinned: true,
      action: {
        label: t.update.apply,
        run: async () => {
          const registration = await navigator.serviceWorker.getRegistration()
          // Alla prima apertura la versione nuova non resta in attesa: è già attiva e basta ricaricare.
          if (registration?.waiting) await updateServiceWorker(true)
          else location.reload()
        },
      },
    })
  }, [needRefresh, toast, updateServiceWorker])
  return null
}
