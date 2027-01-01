import { instantTime, minutesBetween, toInstant } from './time'
import { dayStatus, type WorkDay } from './workday'

/** La barra dello Storico va dalle 5 alle 23. */
const FROM = 5 * 60
const TO = 23 * 60

const percent = (minutes: number) => Math.min(100, Math.max(0, ((minutes - FROM) / (TO - FROM)) * 100))

/** Posizione delle ore di presenza sulla barra, in percentuale. Con un solo orario resta un punto. */
export function daySpan(day: WorkDay, nowMs: number): { left: number; width: number } | null {
  const start = day.clockIn ?? day.clockOut
  if (!start) return null
  const end = day.clockOut ?? (dayStatus(day, nowMs) === 'running' ? toInstant(nowMs) : start)
  const [hours, minutes] = instantTime(start).split(':').map(Number) as [number, number]
  const from = hours * 60 + minutes
  const left = Math.min(97, percent(from))
  return { left, width: Math.max(3, percent(from + minutesBetween(start, end)) - left) }
}
