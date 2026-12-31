import { CircleAlert } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { availableYears, MonthNav } from '../../components/MonthNav'
import { Balance, Card, cx, PageTitle, Section, Segmented } from '../../components/ui'
import { formatBalance, formatBalanceTiny, formatDuration, type LedgerRow } from '../../domain/balance'
import { rowsBetween, summarize, trend } from '../../domain/stats'
import {
  addDays, formatDayMonth, formatLongDay, monthDays, monthOf, monthRange, weekdayIndex, weekStart,
  type DateKey, type MonthKey,
} from '../../domain/time'
import { dayStatus } from '../../domain/workday'
import { useData } from '../../hooks/useData'
import { useToday } from '../../hooks/useNow'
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
        <MonthNav month={month} years={availableYears(days, today)} today={today} onChange={setMonth} />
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
          onOpen={(date) => {
            const row = monthRows.find((r) => r.day.date === date)
            setEditing(row ? { day: row.day } : { newDate: date })
          }}
        />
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
      {editing && <DayEditor target={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <Card className="px-5 py-3.5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tracking-tight">{value}</p>
    </Card>
  )
}

function Calendar({
  month, today, rows, onOpen,
}: { month: MonthKey; today: DateKey; rows: LedgerRow[]; onOpen: (date: DateKey) => void }) {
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
          const balance = row?.result?.balance
          const running = row && !row.result && dayStatus(row.day, Date.now()) === 'running'
          const [tone, text, spoken] =
            balance === undefined
              ? !row
                ? ['text-muted', '', 'nessuna timbratura']
                : running
                  ? ['bg-primary-soft text-primary', '…', 'in corso']
                  : ['bg-warn-soft text-warn', <CircleAlert key="i" size={13} aria-hidden />, 'incompleta']
              : balance > 0
                ? ['bg-pos-soft text-pos', formatBalanceTiny(balance), formatBalance(balance)]
                : balance < 0
                  ? ['bg-neg-soft text-neg', formatBalanceTiny(balance), formatBalance(balance)]
                  : ['bg-field text-muted', '0', 'in pari']
          return (
            <button
              key={date}
              type="button"
              disabled={date > today}
              onClick={() => onOpen(date)}
              className={cx(
                'press flex h-13 flex-col items-center justify-center rounded-xl disabled:opacity-40',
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
          ['bg-pos', 'Positivo'], ['bg-neg', 'Negativo'], ['bg-muted', 'In pari'], ['bg-warn', 'Incompleta'],
        ] as const).map(([color, label]) => (
          <li key={label} className="flex items-center gap-1.5">
            <span className={cx('size-2.5 rounded-full', color)} aria-hidden /> {label}
          </li>
        ))}
      </ul>
    </Card>
  )
}
