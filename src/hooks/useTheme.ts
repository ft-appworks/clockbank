import { useEffect } from 'react'
import type { Theme } from '../data/db'

export function useTheme(theme: Theme | undefined) {
  useEffect(() => {
    if (!theme) return
    try {
      // Copia letta da theme.js prima che il database sia pronto.
      localStorage.setItem('timbrature-theme', theme)
    } catch {
      // Archiviazione bloccata: il tema si applica comunque a questa sessione.
    }
    const system = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && system.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#101017' : '#f5f5fa')
    }
    apply()
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [theme])
}
