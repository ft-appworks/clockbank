import { useSyncExternalStore } from 'react'

interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let pending: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  pending = event as InstallPromptEvent
  notify()
})
window.addEventListener('appinstalled', () => {
  pending = null
  notify()
})

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true

/** iPadOS si presenta come Mac: lo si riconosce dallo schermo touch. */
export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

export const isAndroid = () => /Android/.test(navigator.userAgent)

export function useInstall() {
  const canPrompt = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => pending !== null,
  )
  return {
    canPrompt,
    install: async () => {
      const event = pending
      pending = null
      notify()
      await event?.prompt()
    },
  }
}
