import { TZDate } from '@date-fns/tz'
import { language, locale } from '../i18n'

/** Tutti gli orari mostrati e inseriti sono ora di Roma, qualunque sia il fuso del telefono. */
export const TIME_ZONE = 'Europe/Rome'

/** Giorno di calendario, "2027-01-11". */
export type DateKey = string
/** Istante UTC troncato al minuto, "2027-01-11T07:15Z". */
export type Instant = string
/** Mese di calendario, "2027-01". */
export type MonthKey = string

const MS_PER_MINUTE = 60_000
const MS_PER_DAY = 86_400_000

const romeParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function parts(ms: number): Record<string, string> {
  return Object.fromEntries(romeParts.formatToParts(ms).map((p) => [p.type, p.value]))
}

export function toInstant(ms: number): Instant {
  const truncated = Math.floor(ms / MS_PER_MINUTE) * MS_PER_MINUTE
  return `${new Date(truncated).toISOString().slice(0, 16)}Z`
}

export function instantMs(instant: Instant): number {
  return Date.parse(instant)
}

/** Minuti realmente trascorsi: corretto anche quando nel turno cambia l'ora legale. */
export function minutesBetween(from: Instant, to: Instant): number {
  return Math.round((instantMs(to) - instantMs(from)) / MS_PER_MINUTE)
}

export function addMinutes(instant: Instant, minutes: number): Instant {
  return toInstant(instantMs(instant) + minutes * MS_PER_MINUTE)
}

export function dateKeyOf(ms: number): DateKey {
  const p = parts(ms)
  return `${p.year}-${p.month}-${p.day}`
}

export function timeOf(ms: number): string {
  const p = parts(ms)
  return `${p.hour}:${p.minute}`
}

export function instantDate(instant: Instant): DateKey {
  return dateKeyOf(instantMs(instant))
}

export function instantTime(instant: Instant): string {
  return timeOf(instantMs(instant))
}

/**
 * Converte giorno e ora di Roma in istante.
 * Restituisce null se quell'ora non esiste (salto dell'ora legale) o è malformata.
 */
export function romeInstant(date: DateKey, time: string): Instant | null {
  if (!isDateKey(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const [h, min] = time.split(':').map(Number) as [number, number]
  const instant = toInstant(new TZDate(y, m - 1, d, h, min, TIME_ZONE).getTime())
  return instantDate(instant) === date && instantTime(instant) === time ? instant : null
}

// --- Calendario: aritmetica su giorni puri, senza fusi orari ---

function utc(date: DateKey): Date {
  return new Date(`${date}T00:00:00Z`)
}

function keyFromUtc(date: Date): DateKey {
  return date.toISOString().slice(0, 10)
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = utc(value)
  return !Number.isNaN(d.getTime()) && keyFromUtc(d) === value
}

export function addDays(date: DateKey, days: number): DateKey {
  return keyFromUtc(new Date(utc(date).getTime() + days * MS_PER_DAY))
}

export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / MS_PER_DAY)
}

/** 0 = lunedì … 6 = domenica */
export function weekdayIndex(date: DateKey): number {
  return (utc(date).getUTCDay() + 6) % 7
}

export function weekStart(date: DateKey): DateKey {
  return addDays(date, -weekdayIndex(date))
}

export function monthOf(date: DateKey): MonthKey {
  return date.slice(0, 7)
}

export function addMonths(month: MonthKey, count: number): MonthKey {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7)
}

export function monthRange(month: MonthKey): { from: DateKey; to: DateKey } {
  return { from: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) }
}

export function monthDays(month: MonthKey): DateKey[] {
  const { from, to } = monthRange(month)
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i))
}

// --- Testi nella lingua dell'app ---

const cache = new Map<string, Intl.DateTimeFormat>()

function format(date: DateKey, options: Intl.DateTimeFormatOptions): string {
  const key = locale() + JSON.stringify(options)
  let formatter = cache.get(key)
  if (!formatter) cache.set(key, (formatter = new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', ...options })))
  return formatter.format(utc(date))
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const formatLongDay = (d: DateKey) =>
  capitalize(format(d, { weekday: 'long', day: 'numeric', month: 'long' }))
export const formatFullDay = (d: DateKey) =>
  capitalize(format(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
export const formatShortDay = (d: DateKey) =>
  capitalize(format(d, { weekday: 'short', day: 'numeric', month: 'short' }))
export const formatDayMonth = (d: DateKey) => format(d, { day: 'numeric', month: 'short' })
export const formatWeekday = (d: DateKey) => capitalize(format(d, { weekday: 'long' }))
export const formatMonth = (m: MonthKey) =>
  capitalize(format(`${m}-01`, { month: 'long', year: 'numeric' }))
/** Giorno e mese ricorrenti: "29 giugno", "29 June". */
export const formatMonthDay = (monthDay: string) =>
  format(`2028-${monthDay}`, { day: 'numeric', month: 'long' })

/** Data dentro una frase: in italiano i giorni e i mesi sono minuscoli, in inglese no. */
export const inSentence = (date: string) => (language() === 'it' ? date.toLowerCase() : date)

export const monthNames = () =>
  Array.from({ length: 12 }, (_, i) =>
    capitalize(format(`2027-${String(i + 1).padStart(2, '0')}-01`, { month: 'long' })))
/** Da lunedì a domenica. */
export const weekdayNames = () =>
  Array.from({ length: 7 }, (_, i) => formatWeekday(addDays('2027-01-04', i)))
