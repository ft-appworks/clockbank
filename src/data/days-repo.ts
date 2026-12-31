import { dayDefaults } from '../domain/schedule'
import {
  addDays, dateKeyOf, daysBetween, isDateKey, toInstant, type DateKey,
} from '../domain/time'
import { excludesTimes, resolveTimes, validateDraft, type DayDraft } from '../domain/validation'
import { absenceLabel, dayStatus, type Absence, type AbsenceKind, type WorkDay } from '../domain/workday'
import { t } from '../i18n'
import { db, type ClockBankDb, type Settings } from './db'
import { getSettings } from './settings-repo'

/** Errore con un messaggio già pronto per essere mostrato. */
export class PunchError extends Error {}

/** Cosa serve per annullare: la giornata com'era prima e com'è stata scritta. */
export interface Change {
  saved: WorkDay
  previous: WorkDay | null
}

const stamp = (nowMs: number) => new Date(nowMs).toISOString()

export async function activeDays(store = db): Promise<WorkDay[]> {
  return (await store.days.toArray()).filter((d) => !d.deletedAt)
}

/** Giornata nuova con i valori previsti per quella data. */
function blankDay(date: DateKey, settings: Settings, nowMs: number): WorkDay {
  return {
    date,
    clockIn: null,
    clockOut: null,
    ...dayDefaults(date, settings),
    plannedEarlyMinutes: null,
    note: '',
    createdAt: stamp(nowMs),
    updatedAt: stamp(nowMs),
    deletedAt: null,
  }
}

/** Registra un orario su una giornata senza timbrature, creandola se non esiste. */
async function startDay(
  field: 'clockIn' | 'clockOut',
  nowMs: number,
  replaceAbsence: boolean,
  store: ClockBankDb,
): Promise<Change> {
  return store.transaction('rw', store.days, store.settings, async () => {
    const days = await activeDays(store)
    if (days.some((d) => dayStatus(d, nowMs) === 'running')) {
      throw new PunchError(t.errors.alreadyIn)
    }
    const date = dateKeyOf(nowMs)
    const previous = days.find((d) => d.date === date) ?? null
    if (previous?.clockIn || previous?.clockOut) {
      throw new PunchError(t.errors.dayExistsToday)
    }
    if (previous && excludesTimes(previous.absence) && !replaceAbsence) {
      throw new PunchError(`${t.home.markedAs(absenceLabel(previous.absence!.kind))}.`)
    }
    const saved: WorkDay = {
      ...(previous ?? blankDay(date, await getSettings(store), nowMs)),
      [field]: toInstant(nowMs),
      updatedAt: stamp(nowMs),
    }
    if (excludesTimes(saved.absence)) saved.absence = null
    await store.days.put(saved)
    return { saved, previous }
  })
}

/**
 * Le regole contro le doppie timbrature sono verificate dentro la transazione:
 * due tocchi ravvicinati, o due finestre aperte, non possono passare entrambi.
 * `replaceAbsence` trasforma un giorno di assenza in giornata di lavoro.
 */
export function punchIn(
  nowMs = Date.now(),
  { replaceAbsence = false } = {},
  store = db,
): Promise<Change> {
  return startDay('clockIn', nowMs, replaceAbsence, store)
}

export async function punchOut(nowMs = Date.now(), store = db): Promise<Change> {
  return store.transaction('rw', store.days, async () => {
    const previous = (await activeDays(store)).find((d) => dayStatus(d, nowMs) === 'running')
    if (!previous) throw new PunchError(t.errors.nothingOpen)
    const clockOut = toInstant(nowMs)
    if (clockOut <= previous.clockIn!) {
      throw new PunchError(t.errors.tooSoon)
    }
    const saved = { ...previous, clockOut, updatedAt: stamp(nowMs) }
    await store.days.put(saved)
    return { saved, previous }
  })
}

/** Ingresso dimenticato: registra la sola uscita, da completare in seguito. */
export function punchOutOnly(nowMs = Date.now(), store = db): Promise<Change> {
  return startDay('clockOut', nowMs, false, store)
}

/**
 * Inserimento o modifica manuale. `originalDate` è la data della giornata che si
 * sta modificando (null se è nuova): se cambia, la giornata viene spostata.
 */
export async function saveDay(
  draft: DayDraft,
  originalDate: DateKey | null,
  nowMs = Date.now(),
  store = db,
): Promise<void> {
  await store.transaction('rw', store.days, async () => {
    const others = (await activeDays(store)).filter((d) => d.date !== originalDate)
    if (others.some((d) => d.date === draft.date)) {
      throw new PunchError(t.errors.dayExists)
    }
    const problem = validateDraft(draft, others, nowMs)
    if (problem) throw new PunchError(problem)
    const times = resolveTimes(draft)
    if ('error' in times) throw new PunchError(times.error)

    const original = originalDate ? await store.days.get(originalDate) : undefined
    await store.days.put({
      date: draft.date,
      clockIn: times.clockIn,
      clockOut: times.clockOut,
      breakMinutes: draft.breakMinutes,
      targetMinutes: draft.targetMinutes,
      absence: draft.absence,
      plannedEarlyMinutes: original?.plannedEarlyMinutes ?? null,
      note: draft.note.trim(),
      createdAt: original?.createdAt ?? stamp(nowMs),
      updatedAt: stamp(nowMs),
      deletedAt: null,
    })
    if (original && originalDate !== draft.date) {
      await store.days.put({ ...original, updatedAt: stamp(nowMs), deletedAt: stamp(nowMs) })
    }
  })
}

/** Cambia solo la pausa, o solo l'uscita anticipata, della giornata indicata. */
export async function patchDay(
  date: DateKey,
  patch: Partial<Pick<WorkDay, 'breakMinutes' | 'plannedEarlyMinutes'>>,
  nowMs = Date.now(),
  store = db,
): Promise<void> {
  await store.days.update(date, { ...patch, updatedAt: stamp(nowMs) })
}

export interface AbsenceRange {
  absence: Absence
  from: DateKey
  to: DateKey
  note?: string
}

export interface AbsenceOutcome {
  changes: Change[]
  /** Giorni saltati, per motivo. */
  skipped: { holidays: number; daysOff: number; existing: number }
}

const MAX_RANGE_DAYS = 366

/** Tipi che hanno senso anche in un giorno già libero, se lo si sceglie apposta. */
const ALLOWED_ON_FREE_DAYS: ReadonlySet<AbsenceKind> = new Set(['riposo', 'altro'])

/**
 * Segna un periodo di assenza, saltando festività, giorni senza ore dovute e giornate esistenti.
 * Riposo e Altro su un giorno solo si segnano comunque, anche se era già libero.
 */
export async function addAbsences(
  { absence, from, to, note = '' }: AbsenceRange,
  nowMs = Date.now(),
  store = db,
): Promise<AbsenceOutcome> {
  if (!isDateKey(from) || !isDateKey(to) || to < from) {
    throw new PunchError(t.errors.rangeOrder)
  }
  const length = daysBetween(from, to) + 1
  if (length > MAX_RANGE_DAYS) throw new PunchError(t.errors.rangeLength)
  return store.transaction('rw', store.days, store.settings, async () => {
    const settings = await getSettings(store)
    const taken = new Set((await activeDays(store)).map((d) => d.date))
    const chosen = length === 1 && ALLOWED_ON_FREE_DAYS.has(absence.kind)
    const outcome: AbsenceOutcome = {
      changes: [], skipped: { holidays: 0, daysOff: 0, existing: 0 },
    }
    for (let i = 0; i < length; i++) {
      const day = blankDay(addDays(from, i), settings, nowMs)
      if (taken.has(day.date)) outcome.skipped.existing++
      else if (day.absence && !chosen) outcome.skipped.holidays++
      else if (day.targetMinutes === 0 && !chosen) outcome.skipped.daysOff++
      else {
        const whole = absence.minutes === null || absence.minutes >= day.targetMinutes
        day.absence = { kind: absence.kind, minutes: whole ? null : absence.minutes }
        day.note = note.trim()
        await store.days.put(day)
        outcome.changes.push({ saved: day, previous: null })
      }
    }
    return outcome
  })
}

export async function deleteDay(
  date: DateKey,
  nowMs = Date.now(),
  store = db,
): Promise<Change | null> {
  return store.transaction('rw', store.days, async () => {
    const previous = await store.days.get(date)
    if (!previous || previous.deletedAt) return null
    const saved = { ...previous, updatedAt: stamp(nowMs), deletedAt: stamp(nowMs) }
    await store.days.put(saved)
    return { saved, previous }
  })
}

/** Annulla una modifica, a meno che la giornata non sia cambiata nel frattempo. */
export async function undo(change: Change, nowMs = Date.now(), store = db): Promise<boolean> {
  return store.transaction('rw', store.days, async () => {
    const current = await store.days.get(change.saved.date)
    if (current?.updatedAt !== change.saved.updatedAt) return false
    await store.days.put(
      change.previous
        ? { ...change.previous, updatedAt: stamp(nowMs) }
        : { ...change.saved, updatedAt: stamp(nowMs), deletedAt: stamp(nowMs) },
    )
    return true
  })
}

/** Elimina più giornate insieme; le modifiche restituite servono per annullare tutto. */
export async function deleteDays(
  dates: DateKey[],
  nowMs = Date.now(),
  store = db,
): Promise<Change[]> {
  return store.transaction('rw', store.days, async () => {
    const changes: Change[] = []
    for (const date of dates) {
      const change = await deleteDay(date, nowMs, store)
      if (change) changes.push(change)
    }
    return changes
  })
}

export async function undoAll(changes: Change[], nowMs = Date.now(), store = db): Promise<void> {
  await store.transaction('rw', store.days, async () => {
    for (const change of changes) await undo(change, nowMs, store)
  })
}
