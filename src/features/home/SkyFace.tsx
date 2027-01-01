import type { ReactNode } from 'react'
import { SunArc } from '../../components/Sky'
import { cx } from '../../components/ui'
import { instantTime, type Instant } from '../../domain/time'
import { expectedExit, type homeState, type liveShift, type WorkDay } from '../../domain/workday'
import { t } from '../../i18n'

type HomeKind = ReturnType<typeof homeState>['kind']

/** Ciò che la Home passa al suo blocco centrale, uguale per il Cielo e per il Ticket. */
export interface FaceProps {
  now: number
  kind: HomeKind
  day: WorkDay | null
  due: number
  live: ReturnType<typeof liveShift> | null
  plan: { breakMinutes: number }
  label: string
  value: string
  detail: ReactNode
  word: boolean
  hypotheticalExit: Instant
}

/** Cielo: il turno come cammino del sole, con l'orario dentro l'arco. */
export function SkyFace({ now, kind, day, due, live, label, value, detail, word }: FaceProps) {
  const hero = (
    <Hero sun={{ now, position: sunPosition(kind, due, live?.progress) }} early={live?.earlyMark} label={label} value={value} word={word} />
  )
  return (
    <section className="flex flex-1 flex-col justify-center gap-3 text-center short:gap-1.5">
      {live && due > 0 ? (
        <div
          role="progressbar"
          aria-label={t.home.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.floor(live.progress * 100)}
          // Alto al massimo come l'arco: altrimenti la riga degli orari se ne stacca appena si timbra.
          className="flex max-h-52 flex-1 flex-col"
        >
          {hero}
        </div>
      ) : hero}

      <div className="flex items-center justify-between gap-3">
        {kind !== 'absent' && <Fact label={t.common.entry} value={day?.clockIn ? instantTime(day.clockIn) : '--:--'} />}
        <p className="flex-1 text-balance text-muted short:text-sm">
          {kind === 'absent' ? <span className="line-clamp-2">{detail}</span> : detail}
        </p>
        {kind !== 'absent' && (due > 0 && day?.clockIn && kind !== 'incomplete' ? (
          <Fact label={t.home.expected} value={instantTime(expectedExit(day)!)} />
        ) : (
          <Fact label={t.common.exit} value={day?.clockOut ? instantTime(day.clockOut) : '--:--'} />
        ))}
      </div>
    </section>
  )
}

/** Il sole segue il turno; senza ore da fare mostra la posizione reale. */
function sunPosition(kind: string, due: number, progress = 0): number | null {
  if (due === 0 || kind === 'absent' || kind === 'incomplete') return null
  return kind === 'complete' ? 1 : progress
}

/** L'orario sta dentro l'arco del turno; una parola, che può andare a capo, gli sta sotto. */
function Hero({
  sun, early, label, value, word,
}: { sun: { now: number; position: number | null }; early?: number | null; label: string; value: string; word?: boolean }) {
  const text = (
    <>
      <p className="font-medium text-muted">{label}</p>
      <p
        data-testid="hero-time"
        className={cx(
          'font-bold text-ink',
          word
            ? 'text-[clamp(2.25rem,min(13vw,7.5dvh),4rem)] leading-tight tracking-tight text-balance short:text-[min(9vw,5.2dvh)]'
            : 'text-[clamp(4rem,min(23vw,12dvh),6.5rem)] leading-none tracking-tighter',
        )}
      >
        {value}
      </p>
    </>
  )
  return word ? (
    <>
      <SunArc {...sun} compact />
      <div className="py-1">{text}</div>
    </>
  ) : (
    <SunArc {...sun} early={early}>
      <div className="absolute inset-x-0 bottom-3 short:bottom-2">{text}</div>
    </SunArc>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <p className="min-w-16 shrink-0">
      <span className="block text-sm text-muted">{label}</span>
      <span className="block text-lg leading-tight font-semibold tabular-nums">{value}</span>
    </p>
  )
}
