import type { LedgerRow } from '../domain/balance'
import { formatDuration } from '../domain/balance'
import { formatWeekday, instantTime } from '../domain/time'
import { absenceLabel, isAbsent } from '../domain/workday'
import { t } from '../i18n'

function cell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  // Un testo che inizia così verrebbe eseguito da Excel come formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** Separatore ";" e BOM iniziale: Excel in italiano lo apre con colonne e accenti corretti. */
export function toCsv(ledger: LedgerRow[]): string {
  const rows = ledger.map(({ day, result, running }) => [
    day.date.split('-').reverse().join('/'),
    formatWeekday(day.date),
    day.clockIn ? instantTime(day.clockIn) : '',
    day.clockOut ? instantTime(day.clockOut) : '',
    day.breakMinutes,
    day.targetMinutes,
    day.absence ? absenceLabel(day.absence.kind) : '',
    day.absence ? (day.absence.minutes ?? t.common.wholeDay) : '',
    result ? formatDuration(result.worked) : '',
    result ? result.worked : '',
    result ? result.balance : '',
    result ? running : '',
    isAbsent(day)
      ? (result ? t.csv.absent : t.csv.planned)
      : (result ? t.csv.complete : t.csv.incomplete),
    day.note,
  ])
  return `\uFEFF${[t.csv.header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`
}
