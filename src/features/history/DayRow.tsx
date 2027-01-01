import { CircleAlert, StickyNote } from 'lucide-react'
import { Balance } from '../../components/ui'
import { formatBalance, formatDuration, type LedgerRow } from '../../domain/balance'
import { daySpan } from '../../domain/day-span'
import { formatShortDay, instantDate, instantTime, weekdayIndex, weekdayNames } from '../../domain/time'
import { absenceLabel, dayStatus, isAbsent } from '../../domain/workday'
import { t } from '../../i18n'

interface RowProps { row: LedgerRow; onOpen: () => void }

/** Cielo: la giornata in tre righe, con la barra dei colori del giorno. */
export function SkyRow({ row, onOpen }: RowProps) {
  const { day, result, running } = row
  const nextDay = day.clockOut && instantDate(day.clockOut) !== day.date
  const status = dayStatus(day, Date.now())
  const absent = isAbsent(day)
  const kindLabel = day.absence && absenceLabel(day.absence.kind)
  return (
    <button type="button" onClick={onOpen} data-testid={`day-${day.date}`} className="press block w-full px-5 py-2.5 text-left">
      <span className="flex items-baseline justify-between gap-3">
        <span>
          <span className="font-semibold">{formatShortDay(day.date)}</span>
          {result && !absent && <span className="ml-2 text-sm text-muted tabular-nums">{formatDuration(result.worked)}</span>}
        </span>
        {absent && !result?.balance ? (
          <span className="text-sm font-semibold text-absence">{kindLabel}</span>
        ) : result ? (
          <Balance minutes={result.balance} short className="text-lg" />
        ) : status === 'planned' ? (
          <span className="text-sm font-semibold text-absence">{t.common.planned}</span>
        ) : status === 'running' ? (
          <span className="text-sm font-semibold text-primary">{t.history.inProgress}</span>
        ) : (
          <span className="flex items-center gap-1.5 text-sm font-semibold text-warn">
            <CircleAlert size={16} aria-hidden /> {t.history.incomplete}
          </span>
        )}
      </span>
      <SkyBar row={row} />
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted">
        {absent ? (
          <span>{result ? (result.balance ? t.history.fromTimeBank(kindLabel!) : t.common.wholeDay) : t.common.planned}</span>
        ) : (
          <span className="tabular-nums">
            {day.clockIn ? instantTime(day.clockIn) : '--:--'} - {day.clockOut ? instantTime(day.clockOut) : '--:--'}
            {nextDay && ' (+1)'} · {day.breakMinutes ? t.history.breakOf(day.breakMinutes) : t.history.noBreak}
          </span>
        )}
        {result && <span>{t.history.runningTotal} <Balance minutes={running} className="tabular-nums" /></span>}
      </span>
      {day.absence && !absent && (
        <span className="mt-0.5 block text-sm font-medium text-absence">
          {kindLabel}{day.absence.minutes !== null && ` ${formatDuration(day.absence.minutes)}`}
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

function SkyBar({ row }: { row: LedgerRow }) {
  const span = daySpan(row.day, Date.now())
  if (!span) return null
  const { left, width } = span
  return (
    <span className="day-bar relative my-1 block h-1.5 rounded-full bg-line" aria-hidden>
      <i
        className="absolute inset-y-0 rounded-full"
        // La sfumatura è larga quanto tutta la barra: se ne vede solo il pezzo delle ore lavorate.
        style={{ left: `${left}%`, width: `${width}%`, backgroundSize: `${1e4 / width}% 100%`, backgroundPosition: `${(left / (100 - width)) * 100}% 0` }}
      />
    </span>
  )
}

/** Ticket: una riga di registro, con il giorno a sinistra, gli orari al centro, il saldo a destra. */
export function TicketRow({ row, onOpen }: RowProps) {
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
        <TicketBar row={row} />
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
function TicketBar({ row }: { row: LedgerRow }) {
  const span = daySpan(row.day, Date.now())
  if (!span) return null
  return (
    <span className="relative mt-2 block h-1 rounded-full bg-line" aria-hidden>
      <i className="absolute inset-y-0 rounded-full bg-muted" style={{ left: `${span.left}%`, width: `${span.width}%` }} />
    </span>
  )
}
