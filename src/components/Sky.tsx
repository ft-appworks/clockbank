import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { skyPhase, sunTimes, type SkyPhase } from '../domain/sun'
import { dateKeyOf } from '../domain/time'
import { setStatusBarColor, useIsDark } from '../hooks/useTheme'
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

/** Sfondo della Home: arriva fino ai bordi e sotto la barra di stato. */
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

  useEffect(() => {
    if (!sky) return
    setStatusBarColor(tone.top)
    return () => setStatusBarColor(null)
  }, [sky, tone])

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
    background: `linear-gradient(${tone.top}, ${tone.middle} 55%, ${tone.bottom})`,
  } as CSSProperties
  return (
    <div
      data-sky={phase}
      style={style}
      className="sky relative -mx-4 -mt-[max(0.75rem,env(safe-area-inset-top))] flex flex-1 flex-col gap-3 overflow-hidden rounded-b-[2rem] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 short:gap-2 short:pb-3"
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
  const place = { left: `${position * 100}%`, bottom: `${4 * position * (1 - position) * 100}%` }
  return (
    <div className="sun-band" aria-hidden>
      <div className="sun-arc">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M0 100Q50 -100 100 100" fill="none" stroke="var(--hero-ink)" strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {phase === 'night' ? (
          <svg className="celestial" style={place} viewBox="0 0 32 32">
            <path d="M21.5 26.5A12 12 0 1 1 18 4.2a9.5 9.5 0 0 0 3.5 22.3Z" fill="#f3efd2" />
          </svg>
        ) : (
          <span className={cx('celestial sun', dark && 'sun-dim')} style={place} />
        )}
      </div>
    </div>
  )
}

function Clouds({ dark }: { dark: boolean }) {
  return (
    <div aria-hidden className="absolute inset-0" style={{ opacity: dark ? 0.09 : 0.5 }}>
      {[
        'top-[13%] left-[56%] w-32',
        'top-[40%] left-[-7%] w-24 [animation-duration:110s]',
        'top-[34%] left-[84%] w-28 [animation-duration:140s]',
      ].map((position) => (
        <svg key={position} viewBox="0 -2 124 48" className={cx('cloud absolute', position)}>
          <path d="M20 44a15 15 0 0 1-1-30 22 22 0 0 1 42-4 17 17 0 0 1 28 9 13 13 0 0 1 11 25Z" fill="#fff" />
        </svg>
      ))}
    </div>
  )
}

/** Sfumatura leggera in cima alle altre sezioni. */
export function SkyVeil({ now }: { now: number }) {
  const { tint } = SKY[useIsDark() ? 'dark' : 'light'][skyPhase(now)]
  return (
    <div
      aria-hidden
      className="absolute inset-x-0 top-0 -z-10 h-56"
      style={{ background: `linear-gradient(${tint}, transparent)` }}
    />
  )
}
