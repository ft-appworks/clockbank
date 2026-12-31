import { useEffect } from 'react'
import { useToast } from '../../components/Toast'
import { instantMs, instantTime } from '../../domain/time'
import { dayStatus, dueMinutes, targetExit } from '../../domain/workday'
import { t } from '../../i18n'
import { useData } from '../../hooks/useData'

/** Se il telefono ha sospeso l'app, un avviso arrivato troppo tardi non serve più. */
const MAX_DELAY_MS = 5 * 60_000

/** Avvisa all'orario di uscita previsto, finché l'app resta aperta. */
export function ExitAlert() {
  const { days, settings } = useData()
  const toast = useToast()
  const running = days.find((d) => dayStatus(d, Date.now()) === 'running')
  const exit = settings.exitAlert && running && dueMinutes(running) > 0 ? targetExit(running) : null

  useEffect(() => {
    if (!exit) return
    const at = instantMs(exit)
    if (at <= Date.now()) return
    const timer = setTimeout(async () => {
      if (Date.now() - at > MAX_DELAY_MS) return
      const message = t.home.exitAlert(instantTime(exit))
      toast({ message, durationMs: 0 })
      navigator.vibrate?.([200, 100, 200])
      if ('Notification' in window && Notification.permission === 'granted') {
        const registration = await navigator.serviceWorker?.getRegistration()
        await registration?.showNotification('ClockBank', { body: message, tag: 'uscita', icon: './icon-192.png' })
      }
    }, at - Date.now())
    return () => clearTimeout(timer)
  }, [exit, toast])

  return null
}
