import { CalendarOff, CircleAlert } from 'lucide-react'
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { availableYears, lastMonth, MonthNav } from '../../components/MonthNav'
import { PageHeader } from '../../components/Sky'
import { Balance, Button, Card, cx, Section, Segmented } from '../../components/ui'
import { formatBalance, formatBalanceTiny, formatDuration, type LedgerRow } from '../../domain/balance'
import type { MonthDay } from '../../domain/holidays'
import { holidayName } from '../../domain/holidays'
import { absenceTotals, plannedPeriods, rowsBetween, summarize, trend, type AbsenceTotal, type TrendPoint } from '../../domain/stats'
import {
  addDays, daysBetween, formatLongDay, monthDays, monthOf, monthRange, weekdayIndex, weekStart,
  type DateKey, type MonthKey,
} from '../../domain/time'
import { absenceLabel, dayStatus, isAbsent, type AbsenceKind } from '../../domain/workday'
import { useData, useTicket } from '../../hooks/useData'
import { t } from '../../i18n'
import { useToday } from '../../hooks/useNow'
import { AbsenceSheet } from '../history/AbsenceSheet'
import { DayEditor, type EditorTarget } from '../history/DayEditor'
import { PlannedAbsences } from './PlannedAbsences'
import { TrendChart } from './TrendChart'

const RANGES = ['30', '90', '365', 'all'] as const
type Range = (typeof RANGES)[number]

/** Quanti mesi avanti si può andare per segnare le assenze future. */
const MONTHS_AHEAD = 12

export function StatsPage() {
  const ticket = useTicket()
  const { days, ledger, settings, total } = useData()
  const today = useToday()
  const [month, setMonth] = useState<MonthKey>(() => monthOf(today))
  const [range, setRange] = useState<Range>('90')
  const [editing, setEditing] = useState<EditorTarget | null>(null)
  const [absenceFrom, setAbsenceFrom] = useState<DateKey | null>(null)
  const year = month.slice(0, 4)
  const last = lastMonth(days, today, MONTHS_AHEAD)
  const isFuture = month > monthOf(today)
  const planned = useMemo(() => plannedPeriods(days, today, settings), [days, today, settings])
  const absences = Object.entries(absenceTotals(days, year, today)) as [AbsenceKind, AbsenceTotal][]

  const week = useWeek()
  const { from, to } = monthRange(month)
  const monthRows = rowsBetween(ledger, from, to)
  const s = summarize(monthRows)
  const points = useMemo(
    () => trend(ledger, range === 'all' ? null : addDays(today, -Number(range))),
    [ledger, range, today],
  )

  const tiles = (
    <>
      <Tile label={t.stats.overtime} value={<Balance minutes={s.overtime} />} />
      <Tile label={t.stats.deficit} value={<Balance minutes={s.deficit} />} />
      <Tile label={t.stats.worked} value={formatDuration(s.worked)} />
      <Tile label={t.stats.monthBalance} value={<Balance minutes={s.balance} />} />
      <Tile label={t.stats.days} value={s.days} />
      <Tile label={t.stats.average} value={s.days ? formatDuration(s.average) : '-'} />
    </>
  )

  return (
    <div className="pb-4">
      <PageHeader title={t.nav.stats} />

      <div className="hero-tile mt-2 overflow-hidden rounded-[1.75rem] pt-4 ticket:rounded-3xl">
        <p className="px-5 text-sm text-muted ticket:text-base ticket:font-medium">{t.stats.total}</p>
        <p data-testid="stats-total" className="px-5"><Balance minutes={total} plain className="text-[clamp(2rem,10.5vw,3rem)] leading-tight font-bold tracking-tight ticket:text-[clamp(2rem,11.5vw,3.25rem)] ticket:tracking-[-0.035em]" /></p>
        {points.length > 1 ? <Ridge points={points} ticket={ticket} /> : <div className="h-4" />}
      </div>

      {ticket && (
        <Card className="mt-4 px-5 py-4 max-[349px]:px-4">
          <WeekHours />
        </Card>
      )}

      <Section title={t.stats.month}>
        <MonthNav month={month} years={availableYears(days, today, last)} last={last} onChange={setMonth} />
        <Calendar
          month={month}
          today={today}
          rows={monthRows}
          patronSaint={settings.patronSaint}
          onOpen={(date) => {
            const row = monthRows.find((r) => r.day.date === date)
            if (row) setEditing({ day: row.day })
            else if (date > today) setAbsenceFrom(date)
            else setEditing({ newDate: date })
          }}
        />
        <Button tone={ticket ? 'soft' : 'primary'} className="mt-3 w-full ticket:mt-4" onClick={() => setAbsenceFrom(isFuture ? from : today)}>
          <CalendarOff size={18} aria-hidden /> {t.common.markAbsence}
        </Button>
        <p className="mt-2 text-center text-sm text-muted ticket:mt-3 ticket:text-left">{t.stats.tapDay}</p>
        {ticket ? (
          !isFuture && <Card className="mt-4 grid grid-cols-2 overflow-hidden">{tiles}</Card>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Card className={cx('flex flex-col justify-between gap-3 px-5 py-3.5 max-[349px]:px-3.5', isFuture ? 'col-span-2' : 'row-span-2')}>
              <div>
                <p className="text-sm text-muted">{t.stats.thisWeek}</p>
                <p className="mt-0.5 text-xl font-semibold tracking-tight">{formatDuration(week.worked)}</p>
              </div>
              <WeekBars week={week} />
            </Card>
            {!isFuture && tiles}
          </div>
        )}
      </Section>

      {planned.length > 0 && (
        <Section title={t.common.planned}>
          <PlannedAbsences periods={planned} />
        </Section>
      )}

      {absences.length > 0 && (
        <Section title={t.stats.absencesOf(year)}>
          <div className="grid grid-cols-2 gap-3">
            {absences.map(([kind, total]) => (
              <Card key={kind} className="px-5 py-3.5">
                <p className="text-sm text-muted">{absenceLabel(kind)}</p>
                <p className="mt-0.5 text-xl font-semibold tracking-tight">{absenceText(total)}</p>
                {total.planned > 0 && <p className="text-sm text-muted">{t.stats.planned(total.planned)}</p>}
              </Card>
            ))}
          </div>
        </Section>
      )}

      <Section title={t.stats.trend}>
        <Segmented
          label={t.stats.range}
          value={range}
          onChange={setRange}
          options={RANGES.map((value) => ({ value, label: t.stats.ranges[value] }))}
        />
        <Card className="mt-3 p-4">
          {points.length ? (
            <TrendChart points={points} />
          ) : (
            <p className="px-2 py-10 text-center text-muted">{t.stats.trendEmpty}</p>
          )}
        </Card>
      </Section>
      {absenceFrom && <AbsenceSheet from={absenceFrom} onClose={() => setAbsenceFrom(null)} />}
      {editing && <DayEditor target={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

/** "3 giorni", "6h 00min" oppure entrambi. */
function absenceText({ days, minutes }: AbsenceTotal): string {
  const parts = [
    days > 0 && t.common.days(days),
    minutes > 0 && formatDuration(minutes),
  ].filter(Boolean)
  return parts.join(t.common.and) || t.common.days(0)
}

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-3xl bg-card px-5 py-3.5 max-[349px]:px-3.5 ticket:rounded-none ticket:border-line ticket:bg-transparent ticket:py-3 ticket:not-nth-[-n+2]:border-t ticket:odd:border-r">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tracking-tight max-[349px]:text-lg ticket:text-lg ticket:font-bold">{value}</p>
    </div>
  )
}

/** Andamento della banca ore: colline con il sole sull'ultimo giorno, oppure una sola linea nel Ticket. Il grafico completo sta in fondo. */
function Ridge({ points, ticket }: { points: TrendPoint[]; ticket: boolean }) {
  const values = points.map((p) => p.balance)
  const [low, high] = [Math.min(0, ...values), Math.max(1, ...values)]
  const days = Math.max(1, daysBetween(points[0]!.date, points.at(-1)!.date))
  const at = (p: TrendPoint) => [(daysBetween(points[0]!.date, p.date) / days) * (ticket ? 100 : 94), 100 - ((p.balance - low) / (high - low)) * 100] as const
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${at(p).map((n) => n.toFixed(1)).join(' ')}`).join('')
  const [x, y] = at(points.at(-1)!)
  if (ticket) {
    return (
      <div className="relative mx-5 mt-4 mb-5 h-16" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible">
          <path d={line} fill="none" stroke="var(--tile-line)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <i className="absolute size-2.5 -translate-1/2 rounded-full bg-(--tile-line)" style={{ left: `${x}%`, top: `${y}%` }} />
      </div>
    )
  }
  return (
    <div className="relative mt-5 h-20" aria-hidden>
      <svg viewBox="0 0 100 112" preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <path d={`${line}L100 ${y}V112H0Z`} fill="#fff" opacity="0.18" />
        <path d={`${line}L100 ${y}`} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <i className="celestial sun scale-75" style={{ left: `${x}%`, top: `${y / 1.12}%` }} />
    </div>
  )
}

/** La settimana in corso: il totale e i minuti lavorati da lunedì a domenica. */
function useWeek() {
  const { ledger } = useData()
  const today = useToday()
  const monday = weekStart(today)
  const rows = t.stats.weekInitials.map((_, i) => ledger.find((r) => r.day.date === addDays(monday, i)))
  return { monday, today, rows, minutes: rows.map((r) => r?.result?.worked ?? 0), worked: summarize(rows.filter((r) => r !== undefined)).worked }
}

/** Ore lavorate giorno per giorno, da lunedì a domenica. */
function WeekBars({ week: { monday, today, minutes: worked } }: { week: ReturnType<typeof useWeek> }) {
  const highest = Math.max(480, ...worked)
  return (
    <div className="flex h-20 justify-between gap-1" aria-hidden>
      {worked.map((minutes, i) => (
        <span key={i} className={cx('flex flex-1 flex-col items-center justify-end gap-1 text-xs', addDays(monday, i) === today ? 'font-bold' : 'text-muted')}>
          <i className={cx('w-full max-w-5 rounded-md', minutes ? 'bg-primary' : 'bg-line')} style={{ height: `${Math.max(6, (minutes / highest) * 78)}%` }} />
          {t.stats.weekInitials[i]}
        </span>
      ))}
    </div>
  )
}

/**
 * Ticket: la settimana come un portaoggetti a sette scomparti, che si riempiono con le ore lavorate.
 * Dove non ci sono ore resta il segno usato dal calendario. `tall`: gli scomparti occupano l'altezza disponibile.
 */
export function WeekHours({ tall }: { tall?: boolean }) {
  const { patronSaint } = useData().settings
  const { monday, today, rows, minutes, worked } = useWeek()
  const highest = Math.max(480, ...minutes)
  return (
    <div className={cx('flex flex-col gap-3', tall && 'h-full max-h-88 w-full')}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-muted">{t.stats.thisWeek}</p>
        <p className="text-xl font-bold tracking-tight">{formatDuration(worked)}</p>
      </div>
      <div className={cx('grid grid-cols-7 gap-1.5', tall ? 'min-h-0 flex-1' : 'h-22')} aria-hidden>
        {rows.map((row, i) => {
          const date = addDays(monday, i)
          return (
            <span key={date} className="flex min-h-0 flex-col gap-1 text-center text-sm">
              <span className="slot grid min-h-0 flex-1 place-items-center" style={{ '--tint': `var(--day-${i + 1})` } as CSSProperties}>
                <i style={{ transform: `scaleY(${minutes[i]! / highest})` }} />
                {!minutes[i] && <span className="text-xl font-bold">{cellOf(date, row, patronSaint).text}</span>}
              </span>
              <span className={date === today ? 'font-bold' : 'text-muted'}>{t.stats.weekInitials[i]}</span>
            </span>
          )
        })}
      </div>
    </div>
  )
}

interface Cell {
  tone: string
  text: ReactNode
  spoken: string
}

function cellOf(date: DateKey, row: LedgerRow | undefined, patronSaint: MonthDay | null): Cell {
  if (!row) {
    const holiday = holidayName(date, patronSaint)
    return holiday
      ? { tone: 'text-absence', text: '★', spoken: holiday }
      : { tone: 'text-muted', text: '', spoken: t.stats.noEntry }
  }
  const { day, result } = row
  const status = dayStatus(day, Date.now())
  if (isAbsent(day) || status === 'planned') {
    const { label, letter } = t.absences[day.absence!.kind]
    return { tone: 'bg-absence-soft text-absence', text: letter, spoken: label.toLowerCase() }
  }
  if (!result) {
    return status === 'running'
      ? { tone: 'bg-primary-soft text-primary ticket:text-pos', text: '…', spoken: t.stats.inProgress }
      : { tone: 'bg-warn-soft text-warn ticket:border ticket:border-dashed ticket:border-muted ticket:bg-transparent', text: <CircleAlert size={13} aria-hidden />, spoken: t.stats.incomplete }
  }
  const { balance } = result
  if (balance === 0) return { tone: 'bg-field text-muted ticket:border ticket:border-line ticket:bg-transparent ticket:text-ink', text: '0', spoken: t.stats.even }
  return {
    tone: balance > 0 ? 'bg-pos-soft text-pos' : 'bg-neg-soft text-neg ticket:bg-field ticket:text-ink',
    text: formatBalanceTiny(balance),
    spoken: formatBalance(balance),
  }
}

function Calendar({
  month, today, rows, patronSaint, onOpen,
}: {
  month: MonthKey
  today: DateKey
  rows: LedgerRow[]
  patronSaint: MonthDay | null
  onOpen: (date: DateKey) => void
}) {
  const byDate = new Map(rows.map((r) => [r.day.date, r]))
  const dates = monthDays(month)
  return (
    <Card className="mt-3 p-3">
      <div className="grid grid-cols-7 gap-1 text-center">
        {t.stats.weekInitials.map((d, i) => (
          <span key={i} className="py-1 text-xs font-semibold text-muted" aria-hidden>{d}</span>
        ))}
        {Array.from({ length: weekdayIndex(dates[0]!) }, (_, i) => <span key={`empty-${i}`} />)}
        {dates.map((date) => {
          const row = byDate.get(date)
          const { tone, text, spoken } = cellOf(date, row, patronSaint)
          return (
            <button
              key={date}
              type="button"
              onClick={() => onOpen(date)}
              className={cx(
                'press flex h-13 ticket:h-12 flex-col items-center justify-center rounded-xl',
                tone,
                date === today && 'ring-2 ring-primary ring-inset',
              )}
            >
              <span className="sr-only">{formatLongDay(date)}: {spoken}</span>
              <span aria-hidden className={cx('text-sm', row && 'font-semibold')}>{Number(date.slice(8))}</span>
              <span aria-hidden className="flex h-3.5 items-center text-xs font-semibold max-[349px]:text-[0.6rem] max-[349px]:tracking-tighter">{text}</span>
            </button>
          )
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-muted">
        {([
          ['bg-pos ticket:bg-pos-soft', t.stats.legend.positive],
          ['bg-neg ticket:bg-field', t.stats.legend.negative],
          ['bg-muted ticket:border ticket:border-line ticket:bg-transparent', t.stats.legend.even],
          ['bg-warn ticket:border ticket:border-dashed ticket:border-muted ticket:bg-transparent', t.stats.legend.incomplete],
          ['bg-absence ticket:bg-absence-soft', t.stats.legend.absence],
        ] as const).map(([color, label]) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className={cx('size-2.5 rounded-full ticket:size-3.5 ticket:rounded-[0.25rem]', color)} aria-hidden /> {label}
          </li>
        ))}
      </ul>
    </Card>
  )
}
