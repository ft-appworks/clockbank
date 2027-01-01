import type { CSSProperties, ReactNode } from 'react'
import { skyPhase, sunTimes, type SkyPhase } from '../domain/sun'
import { dateKeyOf } from '../domain/time'
import { useData } from '../hooks/useData'
import { useNow } from '../hooks/useNow'
import { useIsDark } from '../hooks/useTheme'
import { SKY } from './sky-palette'
import { cx } from './ui'

/** Colori del riquadro principale quando lo sfondo è "Semplice". */
const PLAIN = {
  '--hero-ink': 'var(--ink)',
  '--hero-soft': 'var(--muted)',
  '--hero-time': 'var(--primary)',
  '--hero-pos': 'var(--pos)',
  '--hero-track': 'var(--primary-soft)',
  '--hero-fill': 'var(--primary)',
} as CSSProperties

/**
 * Riquadro con il cielo, arrotondato su tutti i lati: su iPhone la barra di stato resta del colore
 * della pagina e un bordo dritto in alto sembrerebbe tagliato.
 */
export function HeroPanel({
  now, sky, sun, children,
}: {
  now: number
  sky: boolean
  /** Avanzamento del turno da 0 a 1; null = posizione reale del sole. */
  sun: number | null
  children: (arc: ReactNode) => ReactNode
}) {
  const dark = useIsDark()
  const phase = skyPhase(now)
  const tone = SKY[dark ? 'dark' : 'light'][phase]

  if (!sky) {
    return <div className="flex flex-1 flex-col gap-3 short:gap-2" style={PLAIN}>{children(null)}</div>
  }
  const style = {
    '--hero-ink': tone.ink,
    '--hero-soft': tone.soft,
    '--hero-time': tone.ink,
    '--hero-pos': tone.ink,
    '--hero-track': `color-mix(in srgb, ${tone.ink} 20%, transparent)`,
    '--hero-fill': tone.ink,
    '--focus': tone.ink,
    background: `linear-gradient(${tone.top}, ${tone.middle} 55%, ${tone.bottom})`,
  } as CSSProperties
  return (
    <div
      data-sky={phase}
      style={style}
      className="sky relative flex short:-mt-2 flex-1 flex-col gap-3 overflow-hidden rounded-[2rem] p-4 short:gap-2 short:pt-3 short:pb-3"
    >
      {phase === 'night' ? <div className="sky-stars" aria-hidden /> : <Clouds dark={dark} />}
      <div className="relative flex flex-1 flex-col gap-3 short:gap-2">
        {children(<SunArc phase={phase} position={sun ?? daylight(now)} dark={dark} />)}
      </div>
    </div>
  )
}

/** Quanto è avanzata la giornata tra alba e tramonto. */
function daylight(now: number): number {
  const { sunrise, sunset } = sunTimes(dateKeyOf(now))
  return Math.min(1, Math.max(0, (now - sunrise) / (sunset - sunrise)))
}

/** Il sole (o la luna) su un arco dall'ingresso all'uscita. Sparisce se non c'è spazio. */
function SunArc({ phase, position, dark }: { phase: SkyPhase; position: number; dark: boolean }) {
  const place = { transform: `translate(${position * 100}%, ${-4 * position * (1 - position) * 100}%)` }
  return (
    <div className="sun-band" aria-hidden>
      <div className="sun-arc">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M0 100Q50 -100 100 100" fill="none" stroke="var(--hero-ink)" strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="celestial-path" style={place}>
          {phase === 'night' ? (
            <svg className="celestial" viewBox="0 0 32 32">
              <path d="M21.5 26.5A12 12 0 1 1 18 4.2a9.5 9.5 0 0 0 3.5 22.3Z" fill="#f3efd2" />
            </svg>
          ) : (
            <span className={cx('celestial sun', dark && 'sun-dim')} />
          )}
        </div>
      </div>
    </div>
  )
}

const CLOUD_BOX = '0 -2 124 48'
const CLOUD =
  'M20 44a15 15 0 0 1-1-30 22 22 0 0 1 42-4 17 17 0 0 1 28 9 13 13 0 0 1 11 25Z'
const cloudOpacity = (dark: boolean) => (dark ? 0.09 : 0.5)

function Clouds({ dark }: { dark: boolean }) {
  return (
    <div aria-hidden className="absolute inset-0" style={{ opacity: cloudOpacity(dark) }}>
      {[
        'top-[13%] left-[56%] w-32',
        'top-[40%] left-[-7%] w-24 [animation-duration:110s]',
        'top-[34%] left-[84%] w-28 [animation-duration:140s]',
      ].map((position) => (
        <svg key={position} viewBox={CLOUD_BOX} className={cx('cloud absolute overflow-visible', position)}>
          <path d={CLOUD} fill="#fff" />
        </svg>
      ))}
    </div>
  )
}

/** Titolo di sezione nello stesso cielo della Home. Con lo sfondo "Semplice" resta il solo testo. */
export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  const now = useNow(60_000)
  const dark = useIsDark()
  const heading = <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
  if (useData().settings.background !== 'sky') {
    return <header className="flex min-h-12 items-center justify-between">{heading}{action}</header>
  }
  const phase = skyPhase(now)
  const { top, middle, bottom, ink } = SKY[dark ? 'dark' : 'light'][phase]
  return (
    <header
      data-sky={phase}
      style={{ '--focus': ink, color: ink, background: `linear-gradient(${top}, ${middle} 55%, ${bottom})` } as CSSProperties}
      className="relative flex min-h-20 items-center justify-between gap-2 overflow-hidden rounded-[2rem] py-4 pr-4 pl-5"
    >
      {phase === 'night' ? (
        <div className="sky-stars" aria-hidden />
      ) : (
        !action && (
          <svg viewBox={CLOUD_BOX} aria-hidden className="absolute top-4 right-7 w-24 overflow-visible" style={{ opacity: cloudOpacity(dark) }}>
            <path d={CLOUD} fill="#fff" />
          </svg>
        )
      )}
      <div className="relative">{heading}</div>
      {action && <div className="relative">{action}</div>}
    </header>
  )
}
