import { ChevronRight, CircleAlert, Plus, StickyNote } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { availableYears, MonthNav } from '../../components/MonthNav'
import { Balance, Button, Card, PageTitle, Segmented } from '../../components/ui'
import type { LedgerRow } from '../../domain/balance'
import { formatDuration } from '../../domain/balance'
import { rowsBetween, summarize } from '../../domain/stats'
import {
  addDays, formatDayMonth, formatMonth, formatShortDay, instantDate, instantTime, monthOf,
  monthRange, weekStart, type MonthKey,
} from '../../domain/time'
import { dayStatus } from '../../domain/workday'
import { useData } from '../../hooks/useData'
import { useToday } from '../../hooks/useNow'
import { DayEditor, suggestDate, type EditorTarget } from './DayEditor'

type View = 'day' | 'week' | 'month'

export function HistoryPage() {
  const { days, ledger } = useData()
  const today = useToday()
  const [view, setView] = useState<View>('day')
  const [month, setMonth] = useState<MonthKey>(() => monthOf(today))
  const [editing, setEditing] = useState<EditorTarget | null>(null)
  const range = monthRange(month)
  const open = (row: LedgerRow) => setEditing({ day: row.day })

  return (
    <div className="grid gap-3 pb-4">
      <PageTitle
        action={
          <Button tone="soft" className="px-4" onClick={() => setEditing({ newDate: suggestDate(days, today) })}>
            <Plus size={20} aria-hidden /> Aggiungi
          </Button>
        }
      >
        Storico
      </PageTitle>
      <Segmented
        label="Raggruppa per"
        value={view}
        onChange={setView}
        options={[
          { value: 'day', label: 'Giorno' },
          { value: 'week', label: 'Settimana' },
          { value: 'month', label: 'Mese' },
        ]}
      />
      <MonthNav month={month} years={availableYears(days, today)} today={today} yearOnly={view === 'month'} onChange={setMonth} />

      {view === 'day' && <DayList rows={rowsBetween(ledger, range.from, range.to)} onOpen={open} empty={`Nessuna timbratura a ${formatMonth(month).toLowerCase()}.`} />}
      {view === 'week' && <WeekList ledger={ledger} month={month} onOpen={open} />}
      {view === 'month' && (
        <MonthList
          ledger={ledger}
          year={month.slice(0, 4)}
          onOpen={(m) => {
            setMonth(m)
            setView('day')
          }}
        />
      )}
      {editing && <DayEditor target={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-3xl bg-card px-6 py-12 text-center text-muted">{children}</p>
}

function DayList({ rows, onOpen, empty }: { rows: LedgerRow[]; onOpen: (row: LedgerRow) => void; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-card">
      {[...rows].reverse().map((row) => (
        <li key={row.day.date}><DayRow row={row} onOpen={() => onOpen(row)} /></li>
      ))}
    </ul>
  )
}

function DayRow({ row, onOpen }: { row: LedgerRow; onOpen: () => void }) {
  const { day, result, running } = row
  const nextDay = day.clockOut && instantDate(day.clockOut) !== day.date
  const inProgress = !result && dayStatus(day, Date.now()) === 'running'
  return (
    <button type="button" onClick={onOpen} data-testid={`day-${day.date}`} className="press block w-full px-5 py-3.5 text-left">
      <span className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{formatShortDay(day.date)}</span>
        {result ? (
          <Balance minutes={result.balance} short className="text-lg" />
        ) : inProgress ? (
          <span className="text-sm font-semibold text-primary">In corso</span>
        ) : (
          <span className="flex items-center gap-1.5 text-sm font-semibold text-warn">
            <CircleAlert size={16} aria-hidden /> Incompleta
          </span>
        )}
      </span>
      <span className="mt-0.5 flex items-baseline justify-between gap-3 text-sm text-muted">
        <span className="tabular-nums">
          {day.clockIn ? instantTime(day.clockIn) : '--:--'} - {day.clockOut ? instantTime(day.clockOut) : '--:--'}
          {nextDay && ' (+1)'} · pausa {day.breakMinutes}
        </span>
        {result && <span className="tabular-nums">{formatDuration(result.worked)}</span>}
      </span>
      {result && (
        <span className="mt-0.5 flex justify-between gap-3 text-sm text-muted">
          <span>Saldo progressivo</span>
          <Balance minutes={running} className="tabular-nums" />
        </span>
      )}
      {day.note && (
        <span className="mt-1.5 flex items-start gap-2 text-sm">
          <StickyNote size={15} className="mt-0.5 shrink-0 text-muted" aria-hidden />
          <span className="line-clamp-2 min-w-0 break-words">{day.note}</span>
        </span>
      )}
    </button>
  )
}

/** Settimane che toccano il mese scelto, sempre intere: il subtotale non viene tagliato dal mese. */
function WeekList({ ledger, month, onOpen }: { ledger: LedgerRow[]; month: MonthKey; onOpen: (row: LedgerRow) => void }) {
  const { from, to } = monthRange(month)
  const weeks: { start: string; rows: LedgerRow[] }[] = []
  for (let start = weekStart(to); start >= weekStart(from); start = addDays(start, -7)) {
    const rows = rowsBetween(ledger, start, addDays(start, 6))
    if (rows.length) weeks.push({ start, rows })
  }
  if (!weeks.length) return <Empty>Nessuna timbratura nelle settimane di {formatMonth(month).toLowerCase()}.</Empty>
  return weeks.map(({ start, rows }) => {
    const summary = summarize(rows)
    return (
      <section key={start} aria-label={`Settimana dal ${formatDayMonth(start)}`}>
        <div className="flex items-baseline justify-between px-1 pt-2 pb-1.5">
          <h2 className="font-semibold">{formatDayMonth(start)} - {formatDayMonth(addDays(start, 6))}</h2>
          <p className="text-sm text-muted">
            {formatDuration(summary.worked)} · <Balance minutes={summary.balance} short />
          </p>
        </div>
        <DayList rows={rows} onOpen={onOpen} empty="" />
      </section>
    )
  })
}

function MonthList({ ledger, year, onOpen }: { ledger: LedgerRow[]; year: string; onOpen: (month: MonthKey) => void }) {
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(12 - i).padStart(2, '0')}`)
    .map((m) => {
      const { from, to } = monthRange(m)
      return { month: m, rows: rowsBetween(ledger, from, to) }
    })
    .filter((m) => m.rows.length)
  if (!months.length) return <Empty>Nessuna timbratura nel {year}.</Empty>
  return (
    <Card className="divide-y divide-line overflow-hidden">
      {months.map(({ month, rows }) => {
        const s = summarize(rows)
        const toComplete = rows.filter((r) => !r.result && dayStatus(r.day, Date.now()) !== 'running').length
        return (
          <button key={month} type="button" onClick={() => onOpen(month)} className="press flex w-full items-center gap-3 px-5 py-4 text-left">
            <span className="flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{formatMonth(month).split(' ')[0]}</span>
                <Balance minutes={s.balance} short className="text-lg" />
              </span>
              <span className="mt-0.5 flex justify-between gap-3 text-sm text-muted">
                <span>{s.days} {s.days === 1 ? 'giorno' : 'giorni'} · {formatDuration(s.worked)}</span>
                <span>progr. <Balance minutes={rows.at(-1)!.running} /></span>
              </span>
              {toComplete > 0 && (
                <span className="mt-1 flex items-center gap-1.5 text-sm font-medium text-warn">
                  <CircleAlert size={15} aria-hidden /> {toComplete} da completare
                </span>
              )}
            </span>
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </button>
        )
      })}
    </Card>
  )
}
