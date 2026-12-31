import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { buildLedger, totalBalance } from '../domain/balance'
import { romeInstant } from '../domain/time'
import type { DayDraft } from '../domain/validation'
import {
  createBackup, isBackupDue, parseBackup, previewRestore, restoreBackup, undoRestore,
} from './backup'
import { exitIcs, googleCalendarUrl } from './calendar'
import { toCsv } from './csv'
import {
  activeDays, deleteDay, punchIn, punchOut, punchOutOnly, saveDay, setBreak, undo,
} from './days-repo'
import { TimbratureDb } from './db'
import { getSettings, updateSettings } from './settings-repo'

const ms = (date: string, time: string) => Date.parse(romeInstant(date, time)!)
const draft = (d: Partial<DayDraft>): DayDraft => ({
  date: '2027-01-11', inTime: '08:15', outTime: '17:00', breakMinutes: 45, targetMinutes: 480, note: '', ...d,
})
const LATER = ms('2027-02-01', '12:00')

let store: TimbratureDb
let n = 0
beforeEach(() => {
  store = new TimbratureDb(`test-${n++}`)
})
const balance = async () => {
  const { initialBalance } = await getSettings(store)
  return totalBalance(buildLedger(await activeDays(store), initialBalance), initialBalance)
}

describe('timbrature', () => {
  it('ingresso e uscita', async () => {
    await punchIn(ms('2027-01-11', '08:15'), store)
    expect(await balance()).toBe(0)
    await punchOut(ms('2027-01-11', '17:30'), store)
    expect(await balance()).toBe(30)
  })

  it('due tocchi simultanei registrano una sola timbratura', async () => {
    const now = ms('2027-01-11', '08:15')
    const results = await Promise.allSettled([punchIn(now, store), punchIn(now, store), punchIn(now + 300, store)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await activeDays(store)).toHaveLength(1)

    const out = ms('2027-01-11', '17:00')
    const outs = await Promise.allSettled([punchOut(out, store), punchOut(out + 60_000, store)])
    expect(outs.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await balance()).toBe(0)
  })

  it('rifiuta l’uscita nello stesso minuto, senza turno e a giornata chiusa', async () => {
    await expect(punchOut(ms('2027-01-11', '08:15'), store)).rejects.toThrow(/turno aperto/)
    await punchIn(ms('2027-01-11', '08:15'), store)
    await expect(punchOut(ms('2027-01-11', '08:15') + 20_000, store)).rejects.toThrow(/attendi/)
    await punchOut(ms('2027-01-11', '17:00'), store)
    await expect(punchIn(ms('2027-01-11', '18:00'), store)).rejects.toThrow(/esiste già/)
  })

  it('il turno sopravvive alla riapertura e passa la mezzanotte', async () => {
    await punchIn(ms('2027-01-11', '22:00'), store)
    store.close()
    store = new TimbratureDb(store.name)
    await punchOut(ms('2027-01-12', '06:45'), store)
    const [d] = await activeDays(store)
    expect(d).toMatchObject({ date: '2027-01-11', clockOut: '2027-01-12T05:45Z' })
    expect(await balance()).toBe(0)
  })

  it('un’uscita dimenticata non blocca il giorno dopo e non tocca il saldo', async () => {
    await punchIn(ms('2027-01-11', '08:15'), store)
    await punchIn(ms('2027-01-12', '08:15'), store)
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
    const entry = await punchIn(ms('2027-01-11', '08:15'), store)
    expect(await undo(entry, ms('2027-01-11', '08:15') + 5000, store)).toBe(true)
    expect(await activeDays(store)).toHaveLength(0)
    await punchIn(ms('2027-01-11', '08:20'), store)
    const exit = await punchOut(ms('2027-01-11', '12:00'), store)
    expect(await undo(exit, ms('2027-01-11', '12:00') + 5000, store)).toBe(true)
    expect((await activeDays(store))[0]?.clockOut).toBeNull()
    const again = await punchOut(ms('2027-01-11', '17:00'), store)
    await setBreak('2027-01-11', 0, LATER, store)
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
    await updateSettings({ targetMinutes: 432, breakMinutes: 30 }, store)
    expect(await balance()).toBe(15)
    await punchIn(ms('2027-02-01', '08:00'), store)
    const last = (await activeDays(store)).find((d) => d.date === '2027-02-01')
    expect(last).toMatchObject({ targetMinutes: 432, breakMinutes: 30 })
  })
})

describe('backup', () => {
  const fill = async () => {
    await updateSettings({ initialBalance: 60, breakMinutes: 30 }, store)
    await saveDay(draft({ outTime: '17:15', note: 'Riunione; "lunga"' }), null, LATER, store)
    await saveDay(draft({ date: '2027-01-12', outTime: '16:30' }), null, LATER, store)
    await saveDay(draft({ date: '2027-01-13' }), null, LATER, store)
    await deleteDay('2027-01-13', LATER, store)
  }

  it('esporta e ripristina dati identici', async () => {
    await fill()
    const text = JSON.stringify(await createBackup(LATER, store))
    const before = await store.days.toArray()
    const target = new TimbratureDb(`restore-${n++}`)
    await restoreBackup(parseBackup(text), 'replace', LATER, target)
    expect(await target.days.toArray()).toEqual(before)
    expect(await getSettings(target)).toMatchObject({ initialBalance: 60, breakMinutes: 30, onboarded: true })
  })

  it('il ripristino si può annullare', async () => {
    await fill()
    const before = await store.days.toArray()
    const empty = await createBackup(LATER, new TimbratureDb(`empty-${n++}`))
    await restoreBackup(empty, 'replace', LATER, store)
    expect(await activeDays(store)).toHaveLength(0)
    expect(await undoRestore(store)).toBe(true)
    expect(await store.days.toArray()).toEqual(before)
    expect(await undoRestore(store)).toBe(false)
  })

  it('l’unione tiene la modifica più recente, comprese le eliminazioni', async () => {
    await fill()
    const other = new TimbratureDb(`other-${n++}`)
    await restoreBackup(await createBackup(LATER, store), 'replace', LATER, other)
    await saveDay(draft({ date: '2027-01-12', outTime: '17:00' }), '2027-01-12', LATER + 60_000, other)
    await saveDay(draft({ date: '2027-01-14' }), null, LATER + 60_000, other)
    await deleteDay('2027-01-11', LATER + 60_000, other)
    await setBreak('2027-01-12', 0, LATER + 120_000, store)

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
    expect(lines[1]).toBe('11/01/2027;Lunedì;08:15;17:15;45;480;8h 15min;495;15;75;Completa;"Riunione; ""lunga"""')
    expect(lines[2]).toBe("12/01/2027;Martedì;08:15;;45;480;;;;;Incompleta;'=1+1")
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
