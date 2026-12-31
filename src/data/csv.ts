import type { LedgerRow } from '../domain/balance'
import { formatDuration } from '../domain/balance'
import { formatWeekday, instantTime } from '../domain/time'
import { ABSENCES, isAbsent } from '../domain/workday'

const HEADER = [
  'Data', 'Giorno', 'Ingresso', 'Uscita', 'Pausa (min)', 'Ore dovute (min)', 'Assenza', 'Assenza (min)',
  'Ore lavorate',
  'Minuti lavorati', 'Saldo giornata (min)', 'Saldo progressivo (min)', 'Stato', 'Note',
]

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
    day.absence ? ABSENCES[day.absence.kind].label : '',
    day.absence ? (day.absence.minutes ?? 'Giornata intera') : '',
    result ? formatDuration(result.worked) : '',
    result ? result.worked : '',
    result ? result.balance : '',
    result ? running : '',
    isAbsent(day) ? (result ? 'Assenza' : 'Programmata') : result ? 'Completa' : 'Incompleta',
    day.note,
  ])
  return `\uFEFF${[HEADER, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`
}
