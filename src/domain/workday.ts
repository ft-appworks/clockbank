import {
  addMinutes, dateKeyOf, instantDate, instantMs, minutesBetween, type DateKey, type Instant,
} from './time'

export type AbsenceKind = 'ferie' | 'permesso' | 'malattia' | 'recupero' | 'festivita'

export interface Absence {
  kind: AbsenceKind
  /** Minuti di assenza; null = giornata intera. */
  minutes: number | null
}

export const ABSENCES: Record<
  AbsenceKind,
  { label: string; letter: string; hourly: boolean }
> = {
  ferie: { label: 'Ferie', letter: 'F', hourly: true },
  permesso: { label: 'Permesso', letter: 'P', hourly: true },
  malattia: { label: 'Malattia', letter: 'M', hourly: false },
  recupero: { label: 'Recupero ore', letter: 'R', hourly: false },
  festivita: { label: 'Festività', letter: '★', hourly: false },
}

export interface WorkDay {
  /** Giorno di ingresso (ora di Roma). Identifica la giornata: una sola per data. */
  date: DateKey
  clockIn: Instant | null
  clockOut: Instant | null
  /** Valori in vigore quel giorno: cambiare le impostazioni non li tocca. */
  breakMinutes: number
  targetMinutes: number
  absence: Absence | null
  /** Anticipo fissato con "Esci prima": cambia solo ciò che la Home mostra, mai il saldo. */
  plannedEarlyMinutes: number | null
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

/**
 * - planned: permesso a ore già segnato, in attesa delle timbrature
 * - absent: assenza per l'intera giornata
 */
export type DayStatus = 'complete' | 'running' | 'missingOut' | 'missingIn' | 'planned' | 'absent'

/** Oltre questa durata un turno aperto è considerato un'uscita dimenticata. */
export const MAX_SHIFT_MINUTES = 16 * 60
/** Oltre questa durata si chiede conferma prima di timbrare l'uscita. */
export const LONG_SHIFT_MINUTES = 12 * 60
/** Sotto questa durata l'uscita è probabilmente un tocco accidentale. */
export const SHORT_SHIFT_MINUTES = 30

type Plan = Pick<WorkDay, 'targetMinutes' | 'absence'>

/** Ore da fare davvero: le assenze le riducono, il recupero no perché si paga con la banca ore. */
export function dueMinutes({ targetMinutes, absence }: Plan): number {
  if (!absence || absence.kind === 'recupero') return targetMinutes
  if (absence.kind === 'festivita' || absence.minutes === null) return 0
  return Math.max(0, targetMinutes - absence.minutes)
}

/** Giornata intera di assenza, senza timbrature. */
export function isAbsent(day: Pick<WorkDay, 'clockIn' | 'clockOut' | 'absence'>): boolean {
  return day.absence !== null && day.absence.minutes === null && !day.clockIn && !day.clockOut
}

/** null finché la giornata non è chiusa: non entra in nessun saldo. */
export function dayResult(day: WorkDay): DayResult | null {
  if (isAbsent(day)) return { presence: 0, worked: 0, balance: 0 - dueMinutes(day) }
  if (!day.clockIn || !day.clockOut) return null
  const presence = minutesBetween(day.clockIn, day.clockOut)
  const worked = Math.max(0, presence - day.breakMinutes)
  return { presence, worked, balance: worked - dueMinutes(day) }
}

/** Uscita ordinaria. */
export function expectedExit(day: Plan & Pick<WorkDay, 'clockIn' | 'breakMinutes'>): Instant | null {
  return day.clockIn ? addMinutes(day.clockIn, dueMinutes(day) + day.breakMinutes) : null
}

/** Uscita da mostrare: quella anticipata se è stata fissata, altrimenti l'ordinaria. */
export function targetExit(day: WorkDay): Instant | null {
  const ordinary = expectedExit(day)
  if (!ordinary || !day.plannedEarlyMinutes) return ordinary
  const early = addMinutes(ordinary, -day.plannedEarlyMinutes)
  return early > day.clockIn! ? early : ordinary
}

export function dayStatus(day: WorkDay, nowMs: number): DayStatus {
  if (day.clockIn && day.clockOut) return 'complete'
  if (isAbsent(day)) return 'absent'
  if (!day.clockIn) {
    return !day.clockOut && day.date >= dateKeyOf(nowMs) ? 'planned' : 'missingIn'
  }
  return nowMs - instantMs(day.clockIn) > MAX_SHIFT_MINUTES * 60_000 ? 'missingOut' : 'running'
}

export interface LiveShift {
  /** Uscita ordinaria. */
  ordinary: Instant
  /** Uscita mostrata in grande: anticipata se fissata. */
  exit: Instant
  /** Secondi all'uscita mostrata, mai negativi. */
  remainingSeconds: number
  /** Minuti interi oltre l'uscita ordinaria. */
  overtimeMinutes: number
  /** Da 0 a 1 rispetto all'uscita ordinaria. */
  progress: number
  /** Posizione dell'uscita anticipata sulla barra, null se non è fissata. */
  earlyMark: number | null
}

/** Si calcola solo dall'orologio: chiudere e riaprire l'app non cambia nulla. */
export function liveShift(day: WorkDay, nowMs: number): LiveShift | null {
  const ordinary = expectedExit(day)
  const exit = targetExit(day)
  if (!day.clockIn || !ordinary || !exit) return null
  const start = instantMs(day.clockIn)
  const end = instantMs(ordinary)
  const ratio = (ms: number) =>
    end === start ? 1 : Math.min(1, Math.max(0, (ms - start) / (end - start)))
  return {
    ordinary,
    exit,
    remainingSeconds: Math.max(0, Math.ceil((instantMs(exit) - nowMs) / 1000)),
    overtimeMinutes: Math.max(0, Math.floor((nowMs - end) / 60_000)),
    progress: ratio(nowMs),
    earlyMark: exit === ordinary ? null : ratio(instantMs(exit)),
  }
}

export interface HomeState {
  kind: 'before' | 'running' | 'complete' | 'incomplete' | 'absent'
  /** Giornata mostrata in Home, se esiste. */
  day: WorkDay | null
  /** Altre giornate da completare, dalla più recente. */
  pending: WorkDay[]
  /** Turno notturno iniziato ieri e chiuso oggi. */
  closedOvernight: WorkDay | null
}

const KIND: Record<DayStatus, HomeState['kind']> = {
  running: 'running',
  complete: 'complete',
  absent: 'absent',
  planned: 'before',
  missingIn: 'incomplete',
  missingOut: 'incomplete',
}

export function homeState(days: WorkDay[], today: DateKey, nowMs: number): HomeState {
  const recent = [...days].sort((a, b) => b.date.localeCompare(a.date))
  const running = recent.find((d) => dayStatus(d, nowMs) === 'running') ?? null
  const day = running ?? recent.find((d) => d.date === today) ?? null
  const pending = recent.filter(
    (d) => d !== day && ['missingIn', 'missingOut'].includes(dayStatus(d, nowMs)),
  )
  const kind = day ? KIND[dayStatus(day, nowMs)] : 'before'
  const closedOvernight =
    kind === 'before'
      ? (recent.find(
          (d) => d.date < today && d.clockIn && d.clockOut && instantDate(d.clockOut) === today,
        ) ?? null)
      : null
  return { kind, day, pending, closedOvernight }
}
