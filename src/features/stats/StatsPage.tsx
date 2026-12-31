import { CalendarOff, CircleAlert } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { availableYears, lastMonth, MonthNav } from '../../components/MonthNav'
import { Balance, Button, Card, cx, PageTitle, Section, Segmented } from '../../components/ui'
import { formatBalance, formatBalanceTiny, formatDuration, type LedgerRow } from '../../domain/balance'
import type { MonthDay } from '../../domain/holidays'
import { holidayName } from '../../domain/holidays'
import { absenceTotals, rowsBetween, summarize, trend, type AbsenceTotal } from '../../domain/stats'
import {
  addDays, formatDayMonth, formatLongDay, monthDays, monthOf, monthRange, weekdayIndex, weekStart,
  type DateKey, type MonthKey,
} from '../../domain/time'
import { ABSENCES, dayStatus, isAbsent, type AbsenceKind } from '../../domain/workday'
import { useData } from '../../hooks/useData'
import { useToday } from '../../hooks/useNow'
import { AbsenceSheet } from '../history/AbsenceSheet'
import { DayEditor, type EditorTarget } from '../history/DayEditor'
import { TrendChart } from './TrendChart'

const RANGES = { '30': '30 giorni', '90': '3 mesi', '365': '1 anno', all: 'Tutto' } as const
type Range = keyof typeof RANGES

export function StatsPage() {
  const { days, ledger, settings, total } = useData()
  const today = useToday()
  const [month, setMonth] = useState<MonthKey>(() => monthOf(today))
  const [range, setRange] = useState<Range>('90')
  const [editing, setEditing] = useState<EditorTarget | null>(null)
  const [absenceFrom, setAbsenceFrom] = useState<DateKey | null>(null)
  const year = month.slice(0, 4)
  const absences = Object.entries(absenceTotals(days, year, today)) as [AbsenceKind, AbsenceTotal][]

  const monday = weekStart(today)
  const week = summarize(rowsBetween(ledger, monday, addDays(monday, 6)))
  const { from, to } = monthRange(month)
  const monthRows = rowsBetween(ledger, from, to)
  const s = summarize(monthRows)
  const points = useMemo(
    () => trend(ledger, settings.initialBalance, range === 'all' ? null : addDays(today, -Number(range))),
    [ledger, settings.initialBalance, range, today],
  )

  return (
    <div className="pb-4">
      <PageTitle>Statistiche</PageTitle>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card className="col-span-2 px-5 py-4">
          <p className="text-sm text-muted">Saldo complessivo</p>
          <p data-testid="stats-total"><Balance minutes={total} className="text-4xl font-bold tracking-tight" /></p>
        </Card>
        <Card className="col-span-2 flex items-end justify-between gap-3 px-5 py-3.5">
          <div>
            <p className="text-sm text-muted">Ore questa settimana</p>
            <p className="mt-0.5 text-xl font-semibold tracking-tight">{formatDuration(week.worked)}</p>
          </div>
          <p className="text-sm whitespace-nowrap text-muted">{formatDayMonth(monday)} - {formatDayMonth(addDays(monday, 6))}</p>
        </Card>
      </div>

      <Section title="Mese">
        <MonthNav month={month} years={availableYears(days, today)} last={lastMonth(days, today)} onChange={setMonth} />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Tile label="Ore lavorate" value={formatDuration(s.worked)} />
          <Tile label="Giorni lavorati" value={s.days} />
          <Tile label="Straordinari" value={<Balance minutes={s.overtime} />} />
          <Tile label="Minuti in negativo" value={<Balance minutes={s.deficit} />} />
          <Tile label="Saldo mensile" value={<Balance minutes={s.balance} />} />
          <Tile label="Media giornaliera" value={s.days ? formatDuration(s.average) : '-'} />
        </div>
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
      </Section>

      <Section title={`Assenze del ${year}`}>
        {absences.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-3">
            {absences.map(([kind, total]) => (
              <Card key={kind} className="px-5 py-3.5">
                <p className="text-sm text-muted">{ABSENCES[kind].label}</p>
                <p className="mt-0.5 text-xl font-semibold tracking-tight">{absenceText(total)}</p>
                {total.planned > 0 && <p className="text-sm text-muted">{total.planned} in programma</p>}
              </Card>
            ))}
          </div>
        )}
        <Button tone="soft" className="w-full" onClick={() => setAbsenceFrom(today)}>
          <CalendarOff size={18} aria-hidden /> Segna assenza
        </Button>
      </Section>

      <Section title="Andamento della banca ore">
        <Segmented
          label="Periodo del grafico"
          value={range}
          onChange={setRange}
          options={(['30', '90', '365', 'all'] as const).map((value) => ({ value, label: RANGES[value] }))}
        />
        <Card className="mt-3 p-4">
          {points.length ? (
            <TrendChart points={points} />
          ) : (
            <p className="px-2 py-10 text-center text-muted">Il grafico compare dopo la prima giornata completata.</p>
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
    days > 0 && `${days} ${days === 1 ? 'giorno' : 'giorni'}`,
    minutes > 0 && formatDuration(minutes),
  ].filter(Boolean)
  return parts.join(' e ') || '0 giorni'
}

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Card className="px-5 py-3.5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tracking-tight">{value}</p>
    </Card>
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
      : { tone: 'text-muted', text: '', spoken: 'nessuna timbratura' }
  }
  const { day, result } = row
  const status = dayStatus(day, Date.now())
  if (isAbsent(day) || status === 'planned') {
    const { label, letter } = ABSENCES[day.absence!.kind]
    return { tone: 'bg-absence-soft text-absence', text: letter, spoken: label.toLowerCase() }
  }
  if (!result) {
    return status === 'running'
      ? { tone: 'bg-primary-soft text-primary', text: '…', spoken: 'in corso' }
      : { tone: 'bg-warn-soft text-warn', text: <CircleAlert size={13} aria-hidden />, spoken: 'incompleta' }
  }
  const { balance } = result
  if (balance === 0) return { tone: 'bg-field text-muted', text: '0', spoken: 'in pari' }
  return {
    tone: balance > 0 ? 'bg-pos-soft text-pos' : 'bg-neg-soft text-neg',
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
        {['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d, i) => (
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
                'press flex h-13 flex-col items-center justify-center rounded-xl',
                tone,
                date === today && 'ring-2 ring-primary ring-inset',
              )}
            >
              <span className="sr-only">{formatLongDay(date)}: {spoken}</span>
              <span aria-hidden className={cx('text-sm', row && 'font-semibold')}>{Number(date.slice(8))}</span>
              <span aria-hidden className="flex h-3.5 items-center text-[0.7rem] font-semibold">{text}</span>
            </button>
          )
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-muted">
        {([
          ['bg-pos', 'Positivo'], ['bg-neg', 'Negativo'], ['bg-muted', 'In pari'],
          ['bg-warn', 'Incompleta'], ['bg-absence', 'Assenza o festa'],
        ] as const).map(([color, label]) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className={cx('size-2.5 rounded-full', color)} aria-hidden /> {label}
          </li>
        ))}
      </ul>
    </Card>
  )
}
