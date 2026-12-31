import { useEffect, useSyncExternalStore } from 'react'
import type { Theme } from '../data/db'

const PAGE = { light: '#f5f5fa', dark: '#101017' }
const isDarkNow = () => document.documentElement.dataset.theme === 'dark'
const listeners = new Set<() => void>()

/** Colore della barra di stato, dove il telefono lo rispetta. null = sfondo della pagina. */
export function setStatusBarColor(color: string | null) {
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', color ?? PAGE[isDarkNow() ? 'dark' : 'light'])
}

export function useIsDark(): boolean {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, isDarkNow)
}

export function useTheme(theme: Theme | undefined) {
  useEffect(() => {
    if (!theme) return
    try {
      // Copia letta da theme.js prima che il database sia pronto.
      localStorage.setItem('clockbank-theme', theme)
    } catch {
      // Archiviazione bloccata: il tema si applica comunque a questa sessione.
    }
    const system = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && system.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      setStatusBarColor(null)
      listeners.forEach((l) => l())
    }
    apply()
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [theme])
}
