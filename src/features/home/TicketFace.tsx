import { ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { cx } from '../../components/ui'
import { instantTime, minutesBetween, toInstant, type Instant } from '../../domain/time'
import { expectedExit } from '../../domain/workday'
import { t } from '../../i18n'
import { WeekHours } from '../stats/StatsPage'
import type { FaceProps } from './SkyFace'

/** Ticket: il turno come un cartellino, con gli orari timbrati sul tagliando. */
export function TicketFace({
  now, kind, day, due, live, plan, label, value, detail, word, hypotheticalExit, onBreak,
}: FaceProps & { onBreak: () => void }) {
  return (
    <section className="timecard flex flex-1 flex-col">
      <div className="timecard-main flex flex-1 flex-col bg-card px-5 pt-4 pb-4 short:pt-3 short:pb-2.5">
        <Figure label={label} value={value} word={word}>{detail}</Figure>
        {live && due > 0 && day?.clockIn && (
          <div
            role="progressbar"
            aria-label={t.home.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(live.progress * 100)}
            className="flex flex-1 flex-col pt-5 short:pt-2"
          >
            <Hours from={day.clockIn} to={live.ordinary} progress={live.progress} early={live.earlyMark} />
          </div>
        )}
        {kind === 'before' && due > 0 && (
          <div className="flex flex-1 flex-col pt-5 short:pt-2"><Hours from={toInstant(now)} to={hypotheticalExit} progress={0} /></div>
        )}
        {kind === 'complete' && day?.clockIn && due > 0 && (
          <div className="flex flex-1 flex-col pt-5 short:pt-2"><Hours from={day.clockIn} to={expectedExit(day)!} progress={1} /></div>
        )}
        {/* Senza ore da fare non c'è un turno da disegnare: al suo posto, la settimana. */}
        {(due === 0 || kind === 'absent' || kind === 'incomplete') && <div className="week-room mt-5 short:mt-2"><WeekHours tall /></div>}
      </div>

      {kind !== 'absent' && (
        <div className="timecard-stub grid grid-cols-3 items-start gap-2 bg-card px-5 pt-3 pb-4 short:pt-2 short:pb-3">
          <Stamp label={t.common.entry} time={day?.clockIn ?? null} />
          {day ? (
            <button type="button" className="press -my-1 flex min-h-11 flex-col items-center rounded-xl py-1" onClick={onBreak}>
              <span className="text-sm text-muted">{t.common.break}</span>
              <span className="mt-1 flex items-center font-mono text-lg leading-tight whitespace-nowrap">{day.breakMinutes} min<span className="sr-only">{t.home.editBreak}</span><ChevronRight size={16} className="-mr-1 text-muted" aria-hidden /></span>
            </button>
          ) : (
            <p className="flex flex-col items-center">
              <span className="text-sm text-muted">{t.common.break}</span>
              <span className="mt-1 font-mono text-lg leading-tight whitespace-nowrap">{plan.breakMinutes} min</span>
            </p>
          )}
          <Stamp label={t.common.exit} time={day?.clockOut ?? null} end />
        </div>
      )}
    </section>
  )
}

/** Ciò che conta adesso, grande e allineato a sinistra come su un cartellino. */
function Figure({ label, value, word, children }: { label: string; value: string; word?: boolean; children: ReactNode }) {
  return (
    <>
      <p className="font-medium text-muted">{label}</p>
      <p
        data-testid="hero-time"
        className={cx(
          '-ml-0.5 font-bold text-ink',
          word
            ? 'py-1 text-[clamp(2.25rem,min(12vw,7dvh),3.5rem)] leading-none tracking-tight text-balance short:text-[min(9vw,5.2dvh)]'
            : 'text-[clamp(4rem,min(31vw,14dvh),8.5rem)] leading-[0.95] max-[359px]:text-[26vw] short:text-[min(26vw,12.25dvh)] tracking-[-0.05em]',
        )}
      >
        {value}
      </p>
      <p className="mt-1.5 text-balance text-muted short:mt-1">{children}</p>
    </>
  )
}

/** Il turno a scomparti, uno per ogni ora: si riempiono man mano che il tempo passa. */
function Hours({ from, to, progress, early = null }: { from: Instant; to: Instant; progress: number; early?: number | null }) {
  const total = Math.max(1, minutesBetween(from, to))
  const first = 60 - Number(instantTime(from).slice(3))
  const marks = Array.from({ length: Math.max(0, Math.ceil((total - first) / 60)) }, (_, i) => first + i * 60)
  return (
    <div className="flex flex-1 flex-col justify-end" aria-hidden>
      <div className="relative max-h-28 min-h-3 flex-1">
        {[0, ...marks].map((start, i) => {
          const end = marks[i] ?? total
          const filled = Math.min(1, Math.max(0, (progress * total - start) / (end - start)))
          return (
            <span key={start} className="absolute inset-y-0 px-px" style={{ left: `${(start / total) * 100}%`, width: `${((end - start) / total) * 100}%` }}>
              <span className="slot block h-full [--tint:var(--hour)]"><i className="origin-left!" style={{ transform: `scaleX(${filled})` }} /></span>
            </span>
          )
        })}
        {early !== null && <i className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${early * 100}%` }} />}
      </div>
      <div className="relative mt-1 h-4 font-mono text-xs leading-4 text-muted">
        {marks.map((at) => at / total > 0.03 && at / total < 0.97 && (
          <span key={at} className="absolute -translate-x-1/2" style={{ left: `${(at / total) * 100}%` }}>
            {Number(instantTime(toInstant(Date.parse(from) + at * 60_000)).slice(0, 2))}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Un orario timbrato, oppure la casella ancora vuota. */
function Stamp({ label, time, end }: { label: string; time: Instant | null; end?: boolean }) {
  // Il timbro cade solo quando si timbra, non a ogni apertura della Home.
  const [atOpening] = useState(time)
  return (
    <p className={cx('flex flex-col', end ? 'items-end' : 'items-start')}>
      <span className="text-sm text-muted">{label}</span>
      <span className={cx('mt-1 font-mono text-lg leading-tight', time ? 'stamp' : 'stamp-blank', time !== atOpening && 'stamp-in')}>{time ? instantTime(time) : '--:--'}</span>
    </p>
  )
}
