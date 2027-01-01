import { useLayoutEffect, type ReactNode } from 'react'
import { skyPhase } from '../domain/sun'
import { useData } from '../hooks/useData'
import { useNow } from '../hooks/useNow'
import { PAGE, useIsDark } from '../hooks/useTheme'
import { SKY } from './sky-palette'

/** La carta su cui poggia tutta l'app, con la luce della finestra che si sposta durante il giorno. */
export function Sky() {
  const now = useNow(60_000)
  const dark = useIsDark()
  const phase = useData().settings.background === 'sky' ? skyPhase(now) : null

  // I colori stanno sulla radice: da lì li leggono anche la barra di stato e le etichette (vedi index.css).
  useLayoutEffect(() => {
    if (!phase) return
    const root = document.documentElement
    const bar = document.querySelector('meta[name="theme-color"]')
    const tone = SKY[dark ? 'dark' : 'light'][phase]
    root.dataset.sky = phase
    for (const [name, color] of Object.entries(tone)) root.style.setProperty(`--sky-${name}`, color)
    bar?.setAttribute('content', tone.top)
    return () => {
      delete root.dataset.sky
      bar?.setAttribute('content', PAGE[dark ? 'dark' : 'light'])
    }
  }, [phase, dark])

  if (!phase) return null
  return (
    <div className="sky" aria-hidden>
      <div className="window"><i /><i /><i /><i /></div>
    </div>
  )
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex min-h-14 items-center justify-between gap-2">
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h1>
      {action}
    </header>
  )
}
