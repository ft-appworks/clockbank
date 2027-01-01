import { useLayoutEffect, type ReactNode } from 'react'
import { skyPhase, sunTimes } from '../domain/sun'
import { dateKeyOf } from '../domain/time'
import { useTicket } from '../hooks/useData'
import { useHashRoute } from '../hooks/useHashRoute'
import { useNow } from '../hooks/useNow'
import { PAGE, useIsDark } from '../hooks/useTheme'
import { PAPER, SKY } from './sky-palette'
import { cx } from './ui'

const CLOUD =
  'M20 44a15 15 0 0 1-1-30 22 22 0 0 1 42-4 17 17 0 0 1 28 9 13 13 0 0 1 11 25Z'

/** Come le stelle, dove non ci sono scritte: in Home tra la data e l'arco, altrove accanto al titolo (nello Storico ci sono i pulsanti). */
const CLOUDS = {
  home: ['top-[10.5%] left-[56%] w-28', 'top-[15%] left-[-8%] w-24 [animation-duration:110s]', 'top-[21%] left-[80%] w-20 [animation-duration:140s]'],
  storico: [],
  statistiche: ['top-[2%] left-[60%] w-28'],
  impostazioni: ['top-[2%] left-[60%] w-28'],
}

/** Lo sfondo di tutta l'app, cielo o carta: segue l'ora e resta fermo mentre la pagina scorre. */
export function Sky() {
  const now = useNow(60_000)
  const dark = useIsDark()
  const ticket = useTicket()
  const phase = skyPhase(now)
  const route = useHashRoute()

  // I colori stanno sulla radice: da lì li leggono anche la barra di stato e i riquadri (vedi index.css).
  useLayoutEffect(() => {
    const root = document.documentElement
    const bar = document.querySelector('meta[name="theme-color"]')
    const tone = (ticket ? PAPER : SKY)[dark ? 'dark' : 'light'][phase]
    root.dataset.look = ticket ? 'ticket' : 'sky'
    root.dataset.sky = phase
    for (const [name, color] of Object.entries(tone)) root.style.setProperty(`--sky-${name}`, color)
    bar?.setAttribute('content', tone.top)
    return () => {
      delete root.dataset.look
      delete root.dataset.sky
      bar?.setAttribute('content', PAGE[dark ? 'dark' : 'light'])
    }
  }, [ticket, phase, dark])

  if (ticket) {
    return (
      <div className="sky" aria-hidden>
        <div className="window"><i /><i /><i /><i /></div>
      </div>
    )
  }
  return (
    <div className="sky" aria-hidden>
      {phase === 'night' ? (
        route !== 'storico' && <div className={cx('sky-stars', route !== 'home' && 'sky-stars-aside')} />
      ) : (
        CLOUDS[route].map((place) => (
          <svg key={place} viewBox="0 -2 124 48" className={cx('cloud absolute overflow-visible', dark ? 'opacity-15' : 'opacity-55', place)}>
            <path d={CLOUD} fill="#fff" />
          </svg>
        ))
      )}
    </div>
  )
}

/** Quanto è avanzata la giornata tra alba e tramonto. */
function daylight(now: number): number {
  const { sunrise, sunset } = sunTimes(dateKeyOf(now))
  return Math.min(1, Math.max(0, (now - sunrise) / (sunset - sunrise)))
}

/** Punto dell'arco, in percentuale: la curva va da (0, 100) a (100, 100) passando per (50, 0). */
const height = (t: number) => 100 - 400 * t * (1 - t)

/**
 * Il turno come cammino del sole, dall'ingresso all'uscita. `position` null = non c'è un turno: il sole è dov'è
 * davvero, senza la linea percorsa e i puntini di ingresso e uscita;
 * `early` è la tacca dell'uscita anticipata. Con `compact` l'arco sta sopra al testo e sparisce se manca spazio.
 */
export function SunArc({
  now, position, early = null, compact, children,
}: { now: number; position: number | null; early?: number | null; compact?: boolean; children?: ReactNode }) {
  const shift = position !== null
  const t = position ?? daylight(now)
  return (
    <div className={cx('sun-arc', compact && 'sun-arc-compact')}>
      <div className="sun-arc-track" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke="var(--ink)" strokeLinecap="round">
          <path d="M-6 100H106" strokeOpacity="0.25" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={shift ? `M${100 * t} ${height(t)}Q${50 + 50 * t} ${-100 + 200 * t} 100 100` : 'M0 100Q50 -100 100 100'} strokeOpacity="0.55" strokeWidth="2" strokeDasharray="0.1 8" vectorEffect="non-scaling-stroke" />
          {shift && <path d={`M0 100Q${50 * t} ${100 - 200 * t} ${100 * t} ${height(t)}`} strokeWidth="4" vectorEffect="non-scaling-stroke" />}
        </svg>
        {shift && <><i className="sun-arc-dot left-0 top-full" /><i className="sun-arc-dot left-full top-full" /></>}
        {early !== null && <i className="sun-arc-dot sun-arc-early" style={{ left: `${early * 100}%`, top: `${height(early)}%` }} />}
        {skyPhase(now) === 'night' ? (
          <svg className="celestial moon" viewBox="-3 -3 38 38" style={{ left: `${t * 100}%`, top: `${height(t)}%` }}>
            <path d="M21.5 26.5A12 12 0 1 1 18 4.2a9.5 9.5 0 0 0 3.5 22.3Z" fill="#f3efd2" />
          </svg>
        ) : (
          <i className="celestial sun" style={{ left: `${t * 100}%`, top: `${height(t)}%` }} />
        )}
      </div>
      {children}
    </div>
  )
}

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex min-h-14 items-center justify-between gap-2 px-1 ticket:px-0">
      <h1 className="text-3xl font-bold tracking-tight ticket:text-[1.75rem] ticket:leading-tight">{title}</h1>
      {action}
    </header>
  )
}
