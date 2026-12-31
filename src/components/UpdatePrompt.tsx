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
      durationMs: 0,
      action: { label: t.update.apply, run: () => void updateServiceWorker(true) },
    })
  }, [needRefresh, toast, updateServiceWorker])
  return null
}
