import type { LedgerRow } from './balance'
import type { DateKey } from './time'
import type { AbsenceKind, WorkDay } from './workday'

export interface Summary {
  /** Giornate completate con timbrature: le assenze non sono giorni lavorati. */
  days: number
  worked: number
  /** Somma dei soli saldi giornalieri positivi. */
  overtime: number
  /** Somma dei soli saldi giornalieri negativi (valore ≤ 0). */
  deficit: number
  balance: number
  /** Media delle ore per giorno lavorato, al minuto. */
  average: number
}

export function rowsBetween(ledger: LedgerRow[], from: DateKey, to: DateKey): LedgerRow[] {
  return ledger.filter((r) => r.day.date >= from && r.day.date <= to)
}

export function summarize(rows: LedgerRow[]): Summary {
  const s: Summary = {
    days: 0, worked: 0, overtime: 0, deficit: 0, balance: 0, average: 0,
  }
  for (const { day, result } of rows) {
    if (!result) continue
    if (day.clockIn) s.days++
    s.worked += result.worked
    s.balance += result.balance
    if (result.balance > 0) s.overtime += result.balance
    else s.deficit += result.balance
  }
  s.average = s.days ? Math.round(s.worked / s.days) : 0
  return s
}

export interface TrendPoint {
  date: DateKey
  balance: number
  /** Variazione della giornata; null per il punto di partenza del periodo. */
  change: number | null
}

/** Andamento della banca ore; `from` null = tutto lo storico. */
export function trend(ledger: LedgerRow[], initialBalance: number, from: DateKey | null): TrendPoint[] {
  const complete = ledger.filter((r) => r.result)
  const first = complete[0]
  if (!first) return []
  const inRange = from ? complete.filter((r) => r.day.date >= from) : complete
  const points: TrendPoint[] = inRange.map((r) => ({
    date: r.day.date, balance: r.running, change: r.result!.balance,
  }))
  if (from && first.day.date < from) {
    const before = complete.filter((r) => r.day.date < from).at(-1)
    points.unshift({ date: from, balance: before?.running ?? initialBalance, change: null })
    // Se nel primo giorno c'è già una giornata, il punto di partenza sarebbe un doppione.
    if (points[1]?.date === from) points.shift()
  }
  return points
}

export interface AbsenceTotal {
  /** Giornate intere già passate, oggi compreso. */
  days: number
  /** Minuti di assenza a ore, già passati. */
  minutes: number
  /** Giornate, intere o a ore, segnate per il futuro. */
  planned: number
}

/** Conteggio delle assenze di un anno, per tipo. */
export function absenceTotals(
  days: WorkDay[],
  year: string,
  today: DateKey,
): Partial<Record<AbsenceKind, AbsenceTotal>> {
  const totals: Partial<Record<AbsenceKind, AbsenceTotal>> = {}
  for (const { date, absence } of days) {
    if (!absence || absence.kind === 'festivita' || !date.startsWith(year)) continue
    const t = (totals[absence.kind] ??= { days: 0, minutes: 0, planned: 0 })
    if (date > today) t.planned++
    else if (absence.minutes === null) t.days++
    else t.minutes += absence.minutes
  }
  return totals
}
