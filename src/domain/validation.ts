import { t } from '../i18n'
import {
  addDays, formatLongDay, inSentence, instantMs, instantTime, isDateKey, minutesBetween, romeInstant,
  type DateKey, type Instant,
} from './time'
import { absenceLabel, MAX_SHIFT_MINUTES, type Absence, type WorkDay } from './workday'
import { formatDuration } from './balance'

export interface DayDraft {
  date: DateKey
  /** "08:15" oppure stringa vuota */
  inTime: string
  outTime: string
  breakMinutes: number
  targetMinutes: number
  absence: Absence | null
  note: string
}

export interface ResolvedTimes {
  clockIn: Instant | null
  clockOut: Instant | null
  /** L'uscita cade il giorno dopo l'ingresso. */
  nextDay: boolean
}

export const MAX_NOTE = 500
export const LIMITS = { break: 240, target: 960 } as const

/** Ferie, permesso, malattia o recupero per l'intera giornata: non prevedono timbrature. */
export const excludesTimes = (absence: Absence | null) =>
  absence !== null && absence.minutes === null && absence.kind !== 'festivita'

/** Un'uscita precedente all'ingresso è intesa come giorno successivo. */
export function resolveTimes(draft: DayDraft): ResolvedTimes | { error: string } {
  if (excludesTimes(draft.absence)) return { clockIn: null, clockOut: null, nextDay: false }
  let clockIn: Instant | null = null
  let clockOut: Instant | null = null
  let nextDay = false
  if (draft.inTime) {
    clockIn = romeInstant(draft.date, draft.inTime)
    if (!clockIn) return { error: t.errors.dst }
  }
  if (draft.outTime) {
    nextDay = Boolean(draft.inTime) && draft.outTime < draft.inTime
    clockOut = romeInstant(nextDay ? addDays(draft.date, 1) : draft.date, draft.outTime)
    if (!clockOut) return { error: t.errors.dst }
  }
  return { clockIn, clockOut, nextDay }
}

/** Restituisce il messaggio per l'utente, oppure null se la giornata si può salvare. */
export function validateDraft(
  draft: DayDraft,
  others: WorkDay[],
  nowMs: number,
): string | null {
  if (!isDateKey(draft.date)) return t.errors.badDate
  if (!draft.absence && !draft.inTime && !draft.outTime) {
    return t.errors.needTime
  }
  if (!inRange(draft.breakMinutes, LIMITS.break)) return t.errors.breakTooLong
  if (!inRange(draft.targetMinutes, LIMITS.target)) return t.errors.dueTooLong
  const { absence } = draft
  if (absence && absence.minutes !== null) {
    const label = absenceLabel(absence.kind)
    if (absence.minutes <= 0) return t.errors.absenceHours(label)
    if (absence.minutes >= draft.targetMinutes) {
      return t.errors.absenceWholeDay(label)
    }
  }

  const times = resolveTimes(draft)
  if ('error' in times) return times.error
  const { clockIn, clockOut } = times

  if (clockIn && clockOut) {
    const presence = minutesBetween(clockIn, clockOut)
    if (presence <= 0) return t.errors.sameTime
    if (presence > MAX_SHIFT_MINUTES) {
      return t.errors.tooLong(formatDuration(presence))
    }
  }
  if (clockIn && instantMs(clockIn) > nowMs) return t.errors.entryFuture
  if (clockOut && instantMs(clockOut) > nowMs) return t.errors.exitFuture

  const clash = others.find((o) => overlaps(clockIn, clockOut, o))
  if (clash) {
    const end = instantTime(clash.clockOut!)
    return t.errors.overlap(inSentence(formatLongDay(clash.date)), instantTime(clash.clockIn!), end)
  }
  return null
}

function inRange(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max
}

/** Confronta solo turni con ingresso e uscita: quelli incompleti non hanno un intervallo certo. */
function overlaps(clockIn: Instant | null, clockOut: Instant | null, other: WorkDay): boolean {
  if (!other.clockIn || !other.clockOut) return false
  const start = instantMs(other.clockIn)
  const end = instantMs(other.clockOut)
  if (clockIn && clockOut) return instantMs(clockIn) < end && instantMs(clockOut) > start
  const point = clockIn ?? clockOut
  return point !== null && instantMs(point) > start && instantMs(point) < end
}
