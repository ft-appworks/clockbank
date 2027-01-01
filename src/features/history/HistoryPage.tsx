import { CalendarOff, ChevronRight, CircleAlert, Plus, StickyNote } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { availableYears, lastMonth, MonthNav } from '../../components/MonthNav'
import { PageHeader } from '../../components/Sky'
import { Balance, Button, Card, Segmented } from '../../components/ui'
import type { LedgerRow } from '../../domain/balance'
import { formatBalance, formatDuration } from '../../domain/balance'
import { daySpan } from '../../domain/day-span'
import { rowsBetween, summarize } from '../../domain/stats'
import {
  addDays, formatDayMonth, formatMonth, inSentence, monthNames, formatShortDay, instantDate, instantTime, monthOf,
  monthRange, weekdayIndex, weekdayNames, weekStart, type DateKey, type MonthKey,
} from '../../domain/time'
import { absenceLabel, dayStatus, isAbsent } from '../../domain/workday'
import { t } from '../../i18n'
import { useData } from '../../hooks/useData'
import { useToday } from '../../hooks/useNow'
import { AbsenceSheet } from './AbsenceSheet'
import { DayEditor, suggestDate, type EditorTarget } from './DayEditor'

type View = 'day' | 'week' | 'month'

/** Il mese scelto resta mentre si passa da una sezione all'altra; il giorno dopo si riparte da quello corrente. */
let chosen: { on: DateKey; month: MonthKey } = { on: '', month: '' }

export function HistoryPage() {
  const { days, ledger } = useData()
  const today = useToday()
  const [view, setView] = useState<View>('day')
  const [month, setMonth] = useState<MonthKey>(() => (chosen.on === today ? chosen.month : monthOf(today)))
  useEffect(() => {
    chosen = { on: today, month }
  }, [today, month])
  const [editing, setEditing] = useState<EditorTarget | null>(null)
  const [addingAbsence, setAddingAbsence] = useState(false)
  const last = lastMonth(days, today)
  const range = monthRange(month)
  const open = (row: LedgerRow) => setEditing({ day: row.day })

  return (
    <div className="grid gap-3 pb-4">
      <PageHeader
        title={t.nav.history}
        action={
          <div className="flex gap-2">
            <Button tone="card" className="min-h-11! px-4!" onClick={() => setAddingAbsence(true)}>
              <CalendarOff size={18} aria-hidden /> <span className="max-[349px]:sr-only">{t.history.absence}</span>
            </Button>
            <Button tone="card" className="min-h-11! w-11 px-0!" aria-label={t.history.addDay} onClick={() => setEditing({ newDate: suggestDate(days, today) })}>
              <Plus size={22} aria-hidden />
            </Button>
          </div>
        }
      />
      <Segmented
        label={t.history.groupBy}
        value={view}
        onChange={setView}
        options={[
          { value: 'day', label: t.history.day },
          { value: 'week', label: t.history.week },
          { value: 'month', label: t.history.month },
        ]}
      />
      <MonthNav month={month} years={availableYears(days, today, last)} last={last} yearOnly={view === 'month'} onChange={setMonth} />

      {view === 'day' && (
        <MonthDays
          key={month}
          rows={rowsBetween(ledger, range.from, range.to)}
          today={today}
          onOpen={open}
          empty={t.history.emptyMonth(inSentence(formatMonth(month)))}
        />
      )}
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
      {addingAbsence && <AbsenceSheet from={today} onClose={() => setAddingAbsence(false)} />}
      {editing && <DayEditor target={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="label bg-card px-5 py-10 text-muted">{children}</p>
}

/** Le assenze programmate stanno in un gruppo a parte, così oggi resta in cima. */
function MonthDays({
  rows, today, onOpen, empty,
}: { rows: LedgerRow[]; today: DateKey; onOpen: (row: LedgerRow) => void; empty: string }) {
  const planned = rows.filter((r) => r.day.date > today)
  const past = rows.filter((r) => r.day.date <= today)
  if (!planned.length) return <DayList rows={past} onOpen={onOpen} empty={empty} />
  return (
    <>
      <details className="group" open={!past.length}>
        <summary className="flex min-h-11 items-center gap-1 px-1 text-sm font-semibold">
          {t.history.plannedDays(planned.length)}
          <ChevronRight size={16} className="transition-transform group-open:rotate-90" aria-hidden />
        </summary>
        <DayList rows={planned} onOpen={onOpen} empty="" />
      </details>
      {past.length > 0 && <DayList rows={past} onOpen={onOpen} empty="" />}
    </>
  )
}

function DayList({ rows, onOpen, empty }: { rows: LedgerRow[]; onOpen: (row: LedgerRow) => void; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <ul className="label divide-y divide-line overflow-hidden bg-card">
      {[...rows].reverse().map((row) => (
        <li key={row.day.date}><DayRow row={row} onOpen={() => onOpen(row)} /></li>
      ))}
    </ul>
  )
}

/** Una riga del registro: il giorno a sinistra, gli orari al centro, il saldo a destra. */
function DayRow({ row, onOpen }: { row: LedgerRow; onOpen: () => void }) {
  const { day, result, running } = row
  const nextDay = day.clockOut && instantDate(day.clockOut) !== day.date
  const status = dayStatus(day, Date.now())
  const absent = isAbsent(day)
  const kindLabel = day.absence && absenceLabel(day.absence.kind)
  return (
    <button type="button" onClick={onOpen} data-testid={`day-${day.date}`} className="press grid w-full grid-cols-[2.25rem_1fr_auto] gap-x-3 px-4 py-2.5 text-left">
      <span className="sr-only">{formatShortDay(day.date)}</span>
      <span className="flex flex-col" aria-hidden>
        <span className="text-[1.375rem] leading-tight font-bold">{Number(day.date.slice(8))}</span>
        <span className="text-sm leading-tight text-muted">{weekdayNames()[weekdayIndex(day.date)]!.slice(0, 3).toLowerCase()}</span>
      </span>

      <span className="min-w-0">
        {absent ? (
          <span className="block leading-7 font-semibold text-absence">{kindLabel}</span>
        ) : (
          <span className="block font-mono text-[0.95rem] leading-7 whitespace-nowrap">
            {day.clockIn ? instantTime(day.clockIn) : '--:--'} - {day.clockOut ? instantTime(day.clockOut) : '--:--'}{nextDay && ' (+1)'}
          </span>
        )}
        <span className="block text-sm leading-tight text-muted">
          {absent
            ? (result ? (result.balance ? t.history.fromTimeBank(kindLabel!) : t.common.wholeDay) : t.common.planned)
            : <>{result && `${formatDuration(result.worked)}, `}{day.breakMinutes ? t.history.breakOf(day.breakMinutes) : t.history.noBreak}</>}
        </span>
        {day.absence && !absent && (
          <span className="mt-0.5 block text-sm font-medium text-absence">
            {kindLabel}{day.absence.minutes !== null && ` ${formatDuration(day.absence.minutes)}`}
          </span>
        )}
      </span>

      <span className="text-right">
        {absent && !result?.balance ? null : result ? (
          <Balance minutes={result.balance} short className="text-lg leading-7 font-bold" />
        ) : status === 'planned' ? (
          <span className="text-sm leading-7 font-semibold text-absence">{t.common.planned}</span>
        ) : status === 'running' ? (
          <span className="text-sm leading-7 font-semibold text-primary">{t.history.inProgress}</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-sm leading-7 font-semibold text-warn">
            <CircleAlert size={16} aria-hidden /> {t.history.incomplete}
          </span>
        )}
        {result && <span className="block text-sm leading-tight whitespace-nowrap text-muted">{t.history.runningTotal} {formatBalance(running)}</span>}
      </span>

      <span className="col-span-2 col-start-2">
        <DayBar row={row} />
        {day.note && (
          <span className="mt-1.5 flex items-start gap-2 text-sm">
            <StickyNote size={15} className="mt-0.5 shrink-0 text-muted" aria-hidden />
            <span className="line-clamp-2 min-w-0 break-words">{day.note}</span>
          </span>
        )}
      </span>
    </button>
  )
}

/** Le ore di presenza su una riga che va dalle 5 alle 23. */
function DayBar({ row }: { row: LedgerRow }) {
  const span = daySpan(row.day, Date.now())
  if (!span) return null
  return (
    <span className="relative mt-2 block h-1 rounded-full bg-line" aria-hidden>
      <i className="absolute inset-y-0 rounded-full bg-muted" style={{ left: `${span.left}%`, width: `${span.width}%` }} />
    </span>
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
  if (!weeks.length) return <Empty>{t.history.emptyWeeks(inSentence(formatMonth(month)))}</Empty>
  return weeks.map(({ start, rows }) => {
    const summary = summarize(rows)
    return (
      <section key={start} aria-label={t.history.weekOf(formatDayMonth(start))}>
        <div className="flex items-baseline justify-between gap-3 pt-3 pb-2">
          <h2 className="text-lg font-bold tracking-tight">{formatDayMonth(start)} - {formatDayMonth(addDays(start, 6))}</h2>
          <p className="text-sm text-muted">
            {formatDuration(summary.worked)} <Balance minutes={summary.balance} short plain className="ml-2 text-ink" />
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
  if (!months.length) return <Empty>{t.history.emptyYear(year)}</Empty>
  return (
    <Card className="divide-y divide-line overflow-hidden">
      {months.map(({ month, rows }) => {
        const s = summarize(rows)
        const toComplete = rows.filter((r) => ['missingIn', 'missingOut'].includes(dayStatus(r.day, Date.now()))).length
        return (
          <button key={month} type="button" onClick={() => onOpen(month)} className="press flex w-full items-center gap-3 px-5 py-4 text-left">
            <span className="flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{monthNames()[Number(month.slice(5)) - 1]}</span>
                <Balance minutes={s.balance} short className="text-lg" />
              </span>
              <span className="mt-0.5 flex justify-between gap-3 text-sm text-muted">
                <span>{t.common.days(s.days)}, {formatDuration(s.worked)}</span>
                <span>{t.history.runningTotal} <Balance minutes={rows.at(-1)!.running} /></span>
              </span>
              {toComplete > 0 && (
                <span className="mt-1 flex items-center gap-1.5 text-sm font-medium text-warn">
                  <CircleAlert size={15} aria-hidden /> {t.history.toComplete(toComplete)}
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
