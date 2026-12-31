import {
  addDays, formatLongDay, instantMs, instantTime, isDateKey, minutesBetween, romeInstant,
  type DateKey, type Instant,
} from './time'
import { ABSENCES, MAX_SHIFT_MINUTES, type Absence, type WorkDay } from './workday'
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

const DST_ERROR = "Questo orario non esiste: quella notte scatta l'ora legale."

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
    if (!clockIn) return { error: DST_ERROR }
  }
  if (draft.outTime) {
    nextDay = Boolean(draft.inTime) && draft.outTime < draft.inTime
    clockOut = romeInstant(nextDay ? addDays(draft.date, 1) : draft.date, draft.outTime)
    if (!clockOut) return { error: DST_ERROR }
  }
  return { clockIn, clockOut, nextDay }
}

/** Restituisce il messaggio per l'utente, oppure null se la giornata si può salvare. */
export function validateDraft(
  draft: DayDraft,
  others: WorkDay[],
  nowMs: number,
): string | null {
  if (!isDateKey(draft.date)) return 'Scegli una data valida.'
  if (!draft.absence && !draft.inTime && !draft.outTime) {
    return "Inserisci almeno l'ingresso o l'uscita."
  }
  if (!inRange(draft.breakMinutes, LIMITS.break)) return 'La pausa può durare al massimo 4 ore.'
  if (!inRange(draft.targetMinutes, LIMITS.target)) return 'Le ore dovute possono essere al massimo 16.'
  const { absence } = draft
  if (absence && absence.minutes !== null) {
    const { label } = ABSENCES[absence.kind]
    if (absence.minutes <= 0) return `Indica quante ore di ${label.toLowerCase()}.`
    if (absence.minutes >= draft.targetMinutes) {
      return `Le ore di ${label.toLowerCase()} coprono tutta la giornata: scegli "Giornata intera".`
    }
  }

  const times = resolveTimes(draft)
  if ('error' in times) return times.error
  const { clockIn, clockOut } = times

  if (clockIn && clockOut) {
    const presence = minutesBetween(clockIn, clockOut)
    if (presence <= 0) return "L'uscita deve essere diversa dall'ingresso."
    if (presence > MAX_SHIFT_MINUTES) {
      return `Il turno durerebbe ${formatDuration(presence)}: controlla gli orari.`
    }
  }
  if (clockIn && instantMs(clockIn) > nowMs) return "L'ingresso non può essere nel futuro."
  if (clockOut && instantMs(clockOut) > nowMs) return "L'uscita non può essere nel futuro."

  const clash = others.find((o) => overlaps(clockIn, clockOut, o))
  if (clash) {
    const end = instantTime(clash.clockOut!)
    return `Si sovrappone al turno di ${formatLongDay(clash.date).toLowerCase()} (${instantTime(clash.clockIn!)} - ${end}).`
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
