import { addMinutes, instantDate, instantMs, minutesBetween, type DateKey, type Instant } from './time'

export interface WorkDay {
  /** Giorno di ingresso (ora di Roma). Identifica la giornata: una sola per data. */
  date: DateKey
  clockIn: Instant | null
  clockOut: Instant | null
  /** Valori in vigore quel giorno: cambiare le impostazioni non li tocca. */
  breakMinutes: number
  targetMinutes: number
  note: string
  createdAt: string
  updatedAt: string
  /** Eliminazione reversibile e riconoscibile quando si uniscono due backup. */
  deletedAt: string | null
}

export interface DayResult {
  presence: number
  worked: number
  balance: number
}

export type DayStatus = 'complete' | 'running' | 'missingOut' | 'missingIn'

/** Oltre questa durata un turno aperto è considerato un'uscita dimenticata. */
export const MAX_SHIFT_MINUTES = 16 * 60
/** Oltre questa durata si chiede conferma prima di timbrare l'uscita. */
export const LONG_SHIFT_MINUTES = 12 * 60
/** Sotto questa durata l'uscita è probabilmente un tocco accidentale. */
export const SHORT_SHIFT_MINUTES = 30

/** null finché la giornata non ha sia ingresso sia uscita: non entra in nessun saldo. */
export function dayResult(day: WorkDay): DayResult | null {
  if (!day.clockIn || !day.clockOut) return null
  const presence = minutesBetween(day.clockIn, day.clockOut)
  const worked = Math.max(0, presence - day.breakMinutes)
  return { presence, worked, balance: worked - day.targetMinutes }
}

export function expectedExit(
  day: Pick<WorkDay, 'clockIn' | 'breakMinutes' | 'targetMinutes'>,
): Instant | null {
  return day.clockIn ? addMinutes(day.clockIn, day.targetMinutes + day.breakMinutes) : null
}

export function dayStatus(day: WorkDay, nowMs: number): DayStatus {
  if (day.clockIn && day.clockOut) return 'complete'
  if (!day.clockIn) return 'missingIn'
  return nowMs - instantMs(day.clockIn) > MAX_SHIFT_MINUTES * 60_000 ? 'missingOut' : 'running'
}

export interface LiveShift {
  exit: Instant
  /** Secondi all'uscita prevista, mai negativi. */
  remainingSeconds: number
  /** Minuti interi oltre l'uscita prevista. */
  overtimeMinutes: number
  /** Da 0 a 1. */
  progress: number
}

/** Si calcola solo dall'orologio: chiudere e riaprire l'app non cambia nulla. */
export function liveShift(day: WorkDay, nowMs: number): LiveShift | null {
  const exit = expectedExit(day)
  if (!day.clockIn || !exit) return null
  const start = instantMs(day.clockIn)
  const end = instantMs(exit)
  return {
    exit,
    remainingSeconds: Math.max(0, Math.ceil((end - nowMs) / 1000)),
    overtimeMinutes: Math.max(0, Math.floor((nowMs - end) / 60_000)),
    progress: end === start ? 1 : Math.min(1, Math.max(0, (nowMs - start) / (end - start))),
  }
}

export interface HomeState {
  kind: 'before' | 'running' | 'complete' | 'incomplete'
  /** Giornata mostrata in Home, se esiste. */
  day: WorkDay | null
  /** Altre giornate da completare, dalla più recente. */
  pending: WorkDay[]
  /** Turno notturno iniziato ieri e chiuso oggi. */
  closedOvernight: WorkDay | null
}

export function homeState(days: WorkDay[], today: DateKey, nowMs: number): HomeState {
  const recent = [...days].sort((a, b) => b.date.localeCompare(a.date))
  const running = recent.find((d) => dayStatus(d, nowMs) === 'running') ?? null
  const day = running ?? recent.find((d) => d.date === today) ?? null
  const pending = recent.filter(
    (d) => d !== day && ['missingIn', 'missingOut'].includes(dayStatus(d, nowMs)),
  )
  let kind: HomeState['kind'] = 'before'
  if (running) kind = 'running'
  else if (day) kind = dayStatus(day, nowMs) === 'complete' ? 'complete' : 'incomplete'

  const closedOvernight =
    kind === 'before'
      ? (recent.find(
          (d) => d.date < today && d.clockIn && d.clockOut && instantDate(d.clockOut) === today,
        ) ?? null)
      : null
  return { kind, day, pending, closedOvernight }
}
