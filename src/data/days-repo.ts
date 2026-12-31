import { dateKeyOf, toInstant, type DateKey } from '../domain/time'
import { resolveTimes, validateDraft, type DayDraft } from '../domain/validation'
import { dayStatus, type WorkDay } from '../domain/workday'
import { db } from './db'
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

/**
 * Le regole contro le doppie timbrature sono verificate dentro la transazione:
 * due tocchi ravvicinati, o due finestre aperte, non possono passare entrambi.
 */
export async function punchIn(nowMs = Date.now(), store = db): Promise<Change> {
  return store.transaction('rw', store.days, store.settings, async () => {
    const days = await activeDays(store)
    if (days.some((d) => dayStatus(d, nowMs) === 'running')) {
      throw new PunchError("L'ingresso è già registrato.")
    }
    const date = dateKeyOf(nowMs)
    if (days.some((d) => d.date === date)) {
      throw new PunchError('Per oggi esiste già una giornata: puoi modificarla dallo Storico.')
    }
    const { breakMinutes, targetMinutes } = await getSettings(store)
    const saved: WorkDay = {
      date,
      clockIn: toInstant(nowMs),
      clockOut: null,
      breakMinutes,
      targetMinutes,
      note: '',
      createdAt: stamp(nowMs),
      updatedAt: stamp(nowMs),
      deletedAt: null,
    }
    await store.days.put(saved)
    return { saved, previous: null }
  })
}

export async function punchOut(nowMs = Date.now(), store = db): Promise<Change> {
  return store.transaction('rw', store.days, async () => {
    const previous = (await activeDays(store)).find((d) => dayStatus(d, nowMs) === 'running')
    if (!previous) throw new PunchError("Non c'è un turno aperto da chiudere.")
    const clockOut = toInstant(nowMs)
    if (clockOut <= previous.clockIn!) {
      throw new PunchError("Hai appena timbrato l'ingresso: attendi almeno un minuto.")
    }
    const saved = { ...previous, clockOut, updatedAt: stamp(nowMs) }
    await store.days.put(saved)
    return { saved, previous }
  })
}

/** Ingresso dimenticato: registra la sola uscita, da completare in seguito. */
export async function punchOutOnly(nowMs = Date.now(), store = db): Promise<Change> {
  return store.transaction('rw', store.days, store.settings, async () => {
    const days = await activeDays(store)
    const date = dateKeyOf(nowMs)
    if (days.some((d) => d.date === date || dayStatus(d, nowMs) === 'running')) {
      throw new PunchError('Per oggi esiste già una giornata: puoi modificarla dallo Storico.')
    }
    const { breakMinutes, targetMinutes } = await getSettings(store)
    const saved: WorkDay = {
      date,
      clockIn: null,
      clockOut: toInstant(nowMs),
      breakMinutes,
      targetMinutes,
      note: '',
      createdAt: stamp(nowMs),
      updatedAt: stamp(nowMs),
      deletedAt: null,
    }
    await store.days.put(saved)
    return { saved, previous: null }
  })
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
      throw new PunchError('Per questa data esiste già una giornata.')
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

/** Cambia solo la pausa della giornata indicata. */
export async function setBreak(
  date: DateKey,
  breakMinutes: number,
  nowMs = Date.now(),
  store = db,
): Promise<void> {
  await store.days.update(date, { breakMinutes, updatedAt: stamp(nowMs) })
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
