import { t } from '../i18n'
import type { Dictionary } from '../i18n/it'
import { addDays, type DateKey } from './time'

/** Giorno ricorrente, "06-29". */
export type MonthDay = string

type Holiday = keyof Dictionary['holidays']

const FIXED: Record<MonthDay, Holiday> = {
  '01-01': 'newYear',
  '01-06': 'epiphany',
  '04-25': 'liberation',
  '05-01': 'labour',
  '06-02': 'republic',
  '08-15': 'assumption',
  '11-01': 'allSaints',
  '12-08': 'immaculate',
  '12-25': 'christmas',
  '12-26': 'stStephen',
}

/** Algoritmo di Meeus per il calendario gregoriano. */
export function easter(year: number): DateKey {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const g = Math.floor((8 * b + 13) / 25)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 19 * l) / 433)
  const month = Math.floor((h + l - 7 * m + 90) / 25)
  const day = (h + l - 7 * m + 33 * month + 19) % 32
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function holidayOf(date: DateKey, patronSaint: MonthDay | null): Holiday | null {
  const monthDay = date.slice(5)
  const year = Number(date.slice(0, 4))
  const fixed = FIXED[monthDay]
  if (fixed) return fixed
  // Festa nazionale dal 2026 (legge 151/2025).
  if (monthDay === '10-04' && year >= 2026) return 'francis'
  const sunday = easter(year)
  if (date === sunday) return 'easter'
  if (date === addDays(sunday, 1)) return 'easterMonday'
  return monthDay === patronSaint ? 'patron' : null
}

/** Nome della festività nazionale o del patrono, null nei giorni normali. */
export function holidayName(date: DateKey, patronSaint: MonthDay | null): string | null {
  const holiday = holidayOf(date, patronSaint)
  return holiday && t.holidays[holiday]
}
