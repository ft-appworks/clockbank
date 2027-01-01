import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { buildLedger, totalBalance } from '../domain/balance'
import { defaultSchedule } from '../domain/schedule'
import { romeInstant } from '../domain/time'
import type { DayDraft } from '../domain/validation'
import {
  createBackup, isBackupDue, parseBackup, previewRestore, restoreBackup, undoRestore,
} from './backup'
import { exitIcs, googleCalendarUrl } from './calendar'
import Dexie from 'dexie'
import { toCsv } from './csv'
import {
  activeDays, addAbsences, deleteDay, deleteDays, patchDay, punchIn, punchOut, punchOutOnly, saveDay, undo, undoAll,
} from './days-repo'
import { ClockBankDb } from './db'
import { getSettings, updateSettings } from './settings-repo'

const ms = (date: string, time: string) => Date.parse(romeInstant(date, time)!)
const draft = (d: Partial<DayDraft>): DayDraft => ({
  date: '2027-01-11', inTime: '08:15', outTime: '17:00', breakMinutes: 45, targetMinutes: 480, absence: null, note: '', ...d,
})
const LATER = ms('2027-02-01', '12:00')

let store: ClockBankDb
let n = 0
beforeEach(() => {
  store = new ClockBankDb(`test-${n++}`)
})
const balance = async () => {
  const { initialBalance } = await getSettings(store)
  return totalBalance(buildLedger(await activeDays(store), initialBalance), initialBalance)
}

describe('timbrature', () => {
  it('ingresso e uscita', async () => {
    await punchIn(ms('2027-01-11', '08:15'), {}, store)
    expect(await balance()).toBe(0)
    await punchOut(ms('2027-01-11', '17:30'), store)
    expect(await balance()).toBe(30)
  })

  it('due tocchi simultanei registrano una sola timbratura', async () => {
    const now = ms('2027-01-11', '08:15')
    const results = await Promise.allSettled([punchIn(now, {}, store), punchIn(now, {}, store), punchIn(now + 300, {}, store)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await activeDays(store)).toHaveLength(1)

    const out = ms('2027-01-11', '17:00')
    const outs = await Promise.allSettled([punchOut(out, store), punchOut(out + 60_000, store)])
    expect(outs.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await balance()).toBe(0)
  })

  it('rifiuta l’uscita nello stesso minuto, senza turno e a giornata chiusa', async () => {
    await expect(punchOut(ms('2027-01-11', '08:15'), store)).rejects.toThrow(/turno aperto/)
    await punchIn(ms('2027-01-11', '08:15'), {}, store)
    await expect(punchOut(ms('2027-01-11', '08:15') + 20_000, store)).rejects.toThrow(/attendi/)
    await punchOut(ms('2027-01-11', '17:00'), store)
    await expect(punchIn(ms('2027-01-11', '18:00'), {}, store)).rejects.toThrow(/esiste già/)
  })

  it('il turno sopravvive alla riapertura e passa la mezzanotte', async () => {
    await punchIn(ms('2027-01-11', '22:00'), {}, store)
    store.close()
    store = new ClockBankDb(store.name)
    await punchOut(ms('2027-01-12', '06:45'), store)
    const [d] = await activeDays(store)
    expect(d).toMatchObject({ date: '2027-01-11', clockOut: '2027-01-12T05:45Z' })
    expect(await balance()).toBe(0)
  })

  it('un’uscita dimenticata non blocca il giorno dopo e non tocca il saldo', async () => {
    await punchIn(ms('2027-01-11', '08:15'), {}, store)
    await punchIn(ms('2027-01-12', '08:15'), {}, store)
    await punchOut(ms('2027-01-12', '17:15'), store)
    expect(await balance()).toBe(15)
    await saveDay(draft({ outTime: '17:30' }), '2027-01-11', LATER, store)
    expect(await balance()).toBe(45)
  })

  it('ingresso dimenticato: registra solo l’uscita, poi si completa', async () => {
    await punchOutOnly(ms('2027-01-11', '17:00'), store)
    expect(await balance()).toBe(0)
    await saveDay(draft({ inTime: '08:00' }), '2027-01-11', LATER, store)
    expect(await balance()).toBe(15)
  })

  it('annulla ingresso e uscita, ma non se la giornata è cambiata', async () => {
    const entry = await punchIn(ms('2027-01-11', '08:15'), {}, store)
    expect(await undo(entry, ms('2027-01-11', '08:15') + 5000, store)).toBe(true)
    expect(await activeDays(store)).toHaveLength(0)
    await punchIn(ms('2027-01-11', '08:20'), {}, store)
    const exit = await punchOut(ms('2027-01-11', '12:00'), store)
    expect(await undo(exit, ms('2027-01-11', '12:00') + 5000, store)).toBe(true)
    expect((await activeDays(store))[0]?.clockOut).toBeNull()
    const again = await punchOut(ms('2027-01-11', '17:00'), store)
    await patchDay('2027-01-11', { breakMinutes: 0 }, LATER, store)
    expect(await undo(again, LATER, store)).toBe(false)
  })
})

describe('modifiche manuali', () => {
  it('aggiunge, sposta, elimina e ripristina', async () => {
    await saveDay(draft({ outTime: '17:15' }), null, LATER, store)
    await expect(saveDay(draft({}), null, LATER, store)).rejects.toThrow(/esiste già/)
    await saveDay(draft({ date: '2027-01-13', outTime: '17:15' }), '2027-01-11', LATER, store)
    expect((await activeDays(store)).map((d) => d.date)).toEqual(['2027-01-13'])
    const removed = await deleteDay('2027-01-13', LATER, store)
    expect(await balance()).toBe(0)
    await undo(removed!, LATER + 1000, store)
    expect(await balance()).toBe(15)
  })

  it('cambiare le impostazioni non tocca lo storico', async () => {
    await saveDay(draft({ outTime: '17:15' }), null, LATER, store)
    await updateSettings({ schedule: defaultSchedule(432, 30) }, store)
    expect(await balance()).toBe(15)
    await punchIn(ms('2027-02-01', '08:00'), {}, store)
    const last = (await activeDays(store)).find((d) => d.date === '2027-02-01')
    expect(last).toMatchObject({ targetMinutes: 432, breakMinutes: 30 })
  })
})

describe('backup', () => {
  const fill = async () => {
    await updateSettings({ initialBalance: 60, schedule: defaultSchedule(480, 30) }, store)
    await saveDay(draft({ outTime: '17:15', note: 'Riunione; "lunga"' }), null, LATER, store)
    await saveDay(draft({ date: '2027-01-12', outTime: '16:30' }), null, LATER, store)
    await saveDay(draft({ date: '2027-01-13' }), null, LATER, store)
    await deleteDay('2027-01-13', LATER, store)
  }

  it('esporta e ripristina dati identici', async () => {
    await fill()
    const text = JSON.stringify(await createBackup(LATER, store))
    const before = await store.days.toArray()
    const target = new ClockBankDb(`restore-${n++}`)
    await restoreBackup(parseBackup(text), 'replace', LATER, target)
    expect(await target.days.toArray()).toEqual(before)
    expect(await getSettings(target)).toMatchObject({ initialBalance: 60, schedule: defaultSchedule(480, 30), onboarded: true })
  })

  it('il ripristino si può annullare', async () => {
    await fill()
    const before = await store.days.toArray()
    const empty = await createBackup(LATER, new ClockBankDb(`empty-${n++}`))
    await restoreBackup(empty, 'replace', LATER, store)
    expect(await activeDays(store)).toHaveLength(0)
    expect(await getSettings(store)).toMatchObject({ initialBalance: 0 })
    expect(await undoRestore(store)).toBe(true)
    expect(await store.days.toArray()).toEqual(before)
    expect(await getSettings(store)).toMatchObject({ initialBalance: 60, schedule: defaultSchedule(480, 30) })
    expect(await undoRestore(store)).toBe(false)
  })

  it('l’unione tiene la modifica più recente, comprese le eliminazioni', async () => {
    await fill()
    const other = new ClockBankDb(`other-${n++}`)
    await restoreBackup(await createBackup(LATER, store), 'replace', LATER, other)
    await saveDay(draft({ date: '2027-01-12', outTime: '17:00' }), '2027-01-12', LATER + 60_000, other)
    await saveDay(draft({ date: '2027-01-14' }), null, LATER + 60_000, other)
    await deleteDay('2027-01-11', LATER + 60_000, other)
    await patchDay('2027-01-12', { breakMinutes: 0 }, LATER + 120_000, store)

    const incoming = await createBackup(LATER + 180_000, other)
    expect(await previewRestore(incoming, store)).toEqual({ inBackup: 2, onDevice: 2, mergeChanges: 2 })
    await restoreBackup(incoming, 'merge', LATER + 180_000, store)
    const days = await activeDays(store)
    expect(days.map((d) => d.date)).toEqual(['2027-01-12', '2027-01-14'])
    expect(days[0]).toMatchObject({ breakMinutes: 0, clockOut: '2027-01-12T15:30Z' })
  })

  it('rifiuta file estranei, danneggiati o più recenti', async () => {
    await fill()
    const good = await createBackup(LATER, store)
    const broken = (patch: object) => () => parseBackup(JSON.stringify({ ...good, ...patch }))
    expect(() => parseBackup('ciao')).toThrow(/leggibile/)
    expect(() => parseBackup('null')).toThrow(/valido/)
    expect(broken({ app: 'altro' })).toThrow(/valido/)
    expect(broken({ version: 99 })).toThrow(/più recente/)
    expect(broken({ settings: { ...good.settings, patronSaint: '99-99' } })).toThrow(/valido/)
    expect(broken({ settings: { ...good.settings, patronSaint: '02-29' } })).not.toThrow()
    expect(broken({ days: [good.days[0], good.days[0]] })).toThrow(/valido/)
    expect(broken({ days: [{ ...good.days[0], clockOut: '2027-01-11T01:00Z' }] })).toThrow(/valido/)
    expect(broken({ days: [{ ...good.days[0], breakMinutes: -5 }] })).toThrow(/valido/)
  })

  it('ricorda il backup solo quando serve', async () => {
    await fill()
    const days = await activeDays(store)
    const DAY = 86_400_000
    expect(isBackupDue(days, null, LATER)).toBe(false)
    expect(isBackupDue([...days, ...days, ...days], null, LATER)).toBe(true)
    expect(isBackupDue(days, new Date(LATER - DAY).toISOString(), LATER + 5 * DAY)).toBe(false)
    expect(isBackupDue(days, new Date(LATER - DAY).toISOString(), LATER + 20 * DAY)).toBe(true)
    expect(isBackupDue(days, new Date(LATER + DAY).toISOString(), LATER + 20 * DAY)).toBe(false)
  })
})

describe('esportazioni', () => {
  it('CSV per Excel in italiano', async () => {
    await saveDay(draft({ outTime: '17:15', note: 'Riunione; "lunga"' }), null, LATER, store)
    await saveDay(draft({ date: '2027-01-12', outTime: '', note: '=1+1' }), null, LATER, store)
    const lines = toCsv(buildLedger(await activeDays(store), 60)).split('\r\n')
    expect(lines[0]!.startsWith('\uFEFFData;Giorno;')).toBe(true)
    expect(lines[1]).toBe('11/01/2027;Lunedì;08:15;17:15;45;480;;;8h 15min;495;15;75;Completa;"Riunione; ""lunga"""')
    expect(lines[2]).toBe("12/01/2027;Martedì;08:15;;45;480;;;;;;;Incompleta;'=1+1")
  })

  it('promemoria in calendario', () => {
    const exit = romeInstant('2027-01-11', '17:00')!
    const ics = exitIcs('2027-01-11', exit, LATER)
    expect(ics).toContain('DTSTART:20270111T160000Z\r\n')
    expect(ics).toContain('DTEND:20270111T160500Z\r\n')
    expect(ics).toContain('DTSTAMP:20270201T110000Z\r\n')
    expect(googleCalendarUrl(exit)).toContain('dates=20270111T160000Z%2F20270111T160500Z')
  })
})

describe('assenze', () => {
  const FERIE = { kind: 'ferie', minutes: null } as const

  it('un periodo salta fine settimana, festività e giornate esistenti', async () => {
    await saveDay(draft({ date: '2027-01-05' }), null, LATER, store)
    const { changes, skipped } = await addAbsences({ absence: FERIE, from: '2027-01-04', to: '2027-01-12' }, LATER, store)
    expect(changes.map((c) => c.saved.date)).toEqual(['2027-01-04', '2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12'])
    expect(skipped).toEqual({ holidays: 1, daysOff: 2, existing: 1 })
    expect(await balance()).toBe(0)
    for (const c of changes) await undo(c, LATER + 1000, store)
    expect(await activeDays(store)).toHaveLength(1)
  })

  it('rifiuta periodi rovesciati e converte le ore che coprono tutta la giornata', async () => {
    await expect(addAbsences({ absence: FERIE, from: '2027-01-12', to: '2027-01-11' }, LATER, store)).rejects.toThrow(/finale/)
    const { changes } = await addAbsences({ absence: { kind: 'permesso', minutes: 480 }, from: '2027-01-11', to: '2027-01-11' }, LATER, store)
    expect(changes[0]!.saved.absence).toEqual({ kind: 'permesso', minutes: null })
  })

  it('permesso a ore segnato prima: la timbratura usa le ore ridotte', async () => {
    await addAbsences({ absence: { kind: 'permesso', minutes: 120 }, from: '2027-01-11', to: '2027-01-11' }, ms('2027-01-10', '20:00'), store)
    await punchIn(ms('2027-01-11', '08:15'), {}, store)
    await punchOut(ms('2027-01-11', '15:00'), store)
    expect(await balance()).toBe(0)
    expect((await activeDays(store))[0]!.absence).toEqual({ kind: 'permesso', minutes: 120 })
  })

  it('timbrare in ferie richiede conferma e trasforma la giornata', async () => {
    const now = ms('2027-01-11', '08:15')
    await addAbsences({ absence: FERIE, from: '2027-01-11', to: '2027-01-11' }, now, store)
    await expect(punchIn(now, {}, store)).rejects.toThrow(/ferie/)
    const change = await punchIn(now, { replaceAbsence: true }, store)
    expect(change.saved).toMatchObject({ absence: null, targetMinutes: 480, breakMinutes: 45 })
    await undo(change, now + 1000, store)
    expect((await activeDays(store))[0]).toMatchObject({ absence: FERIE, clockIn: null })
  })

  it('festivi e sabato: tutto il lavoro è straordinario', async () => {
    await punchIn(ms('2027-01-06', '09:00'), {}, store)
    await punchOut(ms('2027-01-06', '13:00'), store)
    expect(await balance()).toBe(240)
    await punchIn(ms('2027-01-09', '09:00'), {}, store)
    await punchOut(ms('2027-01-09', '13:00'), store)
    expect(await balance()).toBe(480)
  })

  it('uscita fissata: non tocca il saldo, che dipende dalla timbratura reale', async () => {
    await punchIn(ms('2027-01-11', '08:15'), {}, store)
    await patchDay('2027-01-11', { plannedEarlyMinutes: 30 }, ms('2027-01-11', '10:00'), store)
    expect(await balance()).toBe(0)
    await punchOut(ms('2027-01-11', '16:32'), store)
    expect(await balance()).toBe(-28)
  })
})

describe('riposo, altro ed eliminazione di un periodo', () => {
  const add = (kind: 'ferie' | 'riposo' | 'altro', from: string, to = from, note?: string) =>
    addAbsences({ absence: { kind, minutes: null }, from, to, note }, LATER, store)

  it('riposo e altro non toccano il saldo e conservano la nota', async () => {
    await add('riposo', '2027-01-11')
    await add('altro', '2027-01-12', '2027-01-12', '  Corso  ')
    expect(await balance()).toBe(0)
    expect((await activeDays(store)).map((d) => d.note)).toEqual(['', 'Corso'])
  })

  it('su un giorno libero scelto apposta si segnano, le ferie no', async () => {
    expect((await add('riposo', '2027-01-09')).changes).toHaveLength(1)
    expect((await add('altro', '2027-01-06')).changes).toHaveLength(1)
    expect((await add('ferie', '2027-01-10')).changes).toHaveLength(0)
    expect((await add('riposo', '2027-01-15', '2027-01-18')).changes).toHaveLength(2)
    expect(await balance()).toBe(0)
  })

  it('un periodo si elimina e si ripristina tutto insieme', async () => {
    const { changes } = await add('ferie', '2027-01-04', '2027-01-08')
    const removed = await deleteDays(changes.map((c) => c.saved.date), LATER + 1000, store)
    expect(await activeDays(store)).toHaveLength(0)
    await undoAll(removed, LATER + 2000, store)
    expect(await activeDays(store)).toHaveLength(4)
  })
})

describe('lingua', () => {
  it('chi usava già l’app resta in italiano; il ripristino di un vecchio backup non la cambia', async () => {
    await store.settings.put({ id: 'main', initialBalance: 5, onboarded: true } as never)
    expect((await getSettings(store)).language).toBe('it')
    await updateSettings({ language: 'en' }, store)
    const backup = await createBackup(LATER, store)
    expect(backup.settings.language).toBe('en')
    const { language: _omitted, ...withoutLanguage } = backup.settings
    const old = parseBackup(JSON.stringify({ ...backup, version: 2, settings: withoutLanguage }))
    await restoreBackup(old, 'replace', LATER, store)
    expect((await getSettings(store)).language).toBe('en')
  })
})

describe('passaggio dalla versione 1.0', () => {
  const v1Day = (date: string, clockIn: string | null, clockOut: string | null, extra = {}) => ({
    date, clockIn, clockOut, breakMinutes: 45, targetMinutes: 480, note: '',
    createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-01T00:00:00.000Z', deletedAt: null, ...extra,
  })
  // Compreso un sabato con le vecchie regole: il suo saldo storico non deve cambiare.
  const days = [
    v1Day('2027-01-08', '2027-01-08T07:15Z', '2027-01-08T16:15Z', { note: 'à; "b"' }),
    v1Day('2027-01-09', '2027-01-09T08:00Z', '2027-01-09T12:00Z'),
    v1Day('2027-01-11', '2027-01-11T07:15Z', '2027-01-11T15:30Z'),
    v1Day('2027-01-12', '2027-01-12T07:15Z', null),
    v1Day('2027-01-13', '2027-01-13T07:15Z', '2027-01-13T16:00Z', { deletedAt: '2027-01-14T00:00:00.000Z' }),
  ]
  const settings = {
    targetMinutes: 456, breakMinutes: 30, initialBalance: 90, theme: 'dark', exitAlert: false,
  }
  // +90 iniziali; +15; (240-45)-480 = -285; -30
  const EXPECTED = 90 + 15 - 285 - 30

  it('converte il database senza cambiare i saldi', async () => {
    const name = `v1-${n++}`
    const old = new Dexie(name)
    old.version(1).stores({ days: 'date', settings: 'id', snapshots: 'id' })
    await old.table('days').bulkPut(days)
    const row = { id: 'main', ...settings, lastBackupAt: null, onboarded: true, calendarReminder: null }
    await old.table('settings').put(row)
    await old.table('snapshots').put({ id: 'before-restore', takenAt: '2027-01-01T00:00:00.000Z', settings: row, days })
    old.close()

    store = new ClockBankDb(name)
    expect(await balance()).toBe(EXPECTED)
    expect(await store.days.count()).toBe(5)
    expect(await store.days.get('2027-01-08')).toEqual({ ...days[0], absence: null, plannedEarlyMinutes: null })
    const after = await getSettings(store)
    expect(after).toMatchObject({ initialBalance: 90, theme: 'dark', exitAlert: false, onboarded: true, background: 'sky' })
    expect(after.schedule).toEqual(defaultSchedule(456, 30))
    expect(after).not.toHaveProperty('targetMinutes')
    expect(await undoRestore(store)).toBe(true)
    expect(await balance()).toBe(EXPECTED)
  })

  it('ripristina un backup della 1.0 con gli stessi saldi', async () => {
    const v1 = { app: 'clockbank', version: 1, exportedAt: '2027-01-14T10:00:00.000Z', settings, days }
    await restoreBackup(parseBackup(JSON.stringify(v1)), 'replace', LATER, store)
    expect(await balance()).toBe(EXPECTED)
    expect((await getSettings(store)).schedule).toEqual(defaultSchedule(456, 30))
    const again = parseBackup(JSON.stringify(await createBackup(LATER, store)))
    expect(again.version).toBe(3)
    expect(again.days).toHaveLength(5)
  })

  it('un backup con assenze torna identico e uno incoerente viene rifiutato', async () => {
    await addAbsences({ absence: { kind: 'recupero', minutes: null }, from: '2027-01-11', to: '2027-01-11' }, LATER, store)
    await addAbsences({ absence: { kind: 'permesso', minutes: 60 }, from: '2027-01-12', to: '2027-01-12' }, LATER, store)
    const good = await createBackup(LATER, store)
    expect(parseBackup(JSON.stringify(good)).days).toEqual(good.days)
    const bad = { ...good, days: [{ ...good.days[0], clockIn: '2027-01-11T07:15Z' }] }
    expect(() => parseBackup(JSON.stringify(bad))).toThrow(/valido/)
    const empty = { ...good, days: [{ ...good.days[0], absence: null }] }
    expect(() => parseBackup(JSON.stringify(empty))).toThrow(/valido/)
  })
})
