import type { DateKey } from './time'
import { dayResult, type DayResult, type WorkDay } from './workday'

export interface LedgerRow {
  day: WorkDay
  /** null se la giornata è in corso, incompleta o non ancora arrivata. */
  result: DayResult | null
  /** Saldo della banca ore al termine di questa giornata. */
  running: number
}

/**
 * Registro completo in ordine di data. I saldi si ricavano sempre da qui e non
 * vengono mai salvati, quindi modificare una giornata aggiorna tutte le successive.
 * Le assenze programmate dopo `today` compaiono ma non contano ancora.
 */
export function buildLedger(
  days: WorkDay[],
  initialBalance: number,
  today: DateKey = '9999-12-31',
): LedgerRow[] {
  let running = initialBalance
  return [...days]
    .filter((d) => !d.deletedAt)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => {
      const result = day.date > today ? null : dayResult(day)
      running += result?.balance ?? 0
      return { day, result, running }
    })
}

export function totalBalance(ledger: LedgerRow[], initialBalance: number): number {
  return ledger.at(-1)?.running ?? initialBalance
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 480 → "8h 00min" */
export function formatDuration(minutes: number): string {
  const abs = Math.abs(minutes)
  return `${Math.floor(abs / 60)}h ${pad(abs % 60)}min`
}

const sign = (minutes: number) => (minutes > 0 ? '+' : minutes < 0 ? '-' : '')

/** 155 → "+2h 35min", -75 → "-1h 15min", 0 → "0h 00min" */
export function formatBalance(minutes: number): string {
  return `${sign(minutes)}${formatDuration(minutes)}`
}

/** 15 → "+15 min", -75 → "-1h 15min" */
export function formatBalanceShort(minutes: number): string {
  return Math.abs(minutes) < 60
    ? `${sign(minutes)}${Math.abs(minutes)} min`
    : formatBalance(minutes)
}

/** Per le celle del calendario: 15 → "+15", -75 → "-1:15" */
export function formatBalanceTiny(minutes: number): string {
  const abs = Math.abs(minutes)
  return `${sign(minutes)}${abs < 60 ? abs : `${Math.floor(abs / 60)}:${pad(abs % 60)}`}`
}

/** 8870 → "2h 27min 50s" */
export function formatCountdown(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return `${h > 0 ? `${h}h ` : ''}${h > 0 ? pad(m) : m}min ${pad(seconds % 60)}s`
}
