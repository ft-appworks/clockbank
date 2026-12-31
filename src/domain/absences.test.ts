import { describe, expect, it } from 'vitest'
import { buildLedger, totalBalance } from './balance'
import { easter, holidayName } from './holidays'
import { dayDefaults, defaultSchedule } from './schedule'
import { absenceTotals, plannedPeriods, summarize } from './stats'
import { skyPhase, sunTimes } from './sun'
import { instantTime, romeInstant, timeOf } from './time'
import { validateDraft, type DayDraft } from './validation'
import {
  dayResult, dayStatus, dueMinutes, expectedExit, homeState, liveShift, targetExit, type WorkDay,
} from './workday'

const ms = (date: string, time: string) => Date.parse(romeInstant(date, time)!)
const day = (date: string, inTime: string | null, outTime: string | null, extra: Partial<WorkDay> = {}): WorkDay => ({
  date,
  clockIn: inTime && romeInstant(date, inTime),
  clockOut: outTime && romeInstant(date, outTime),
  breakMinutes: 45, targetMinutes: 480, absence: null, plannedEarlyMinutes: null, note: '',
  createdAt: '', updatedAt: '', deletedAt: null, ...extra,
})
const whole = (kind: NonNullable<WorkDay['absence']>['kind']) => ({ absence: { kind, minutes: null } })

describe('assenze e banca ore', () => {
  it('ferie, permesso e malattia non toccano il saldo, il recupero lo scala', () => {
    for (const kind of ['ferie', 'permesso', 'malattia', 'riposo', 'altro', 'festivita'] as const) {
      expect(dayResult(day('2027-01-11', null, null, whole(kind)))?.balance).toBe(0)
    }
    const ledger = buildLedger([day('2027-01-11', null, null, whole('recupero'))], 600, '2027-01-11')
    expect(totalBalance(ledger, 600)).toBe(120)
  })

  it('un recupero programmato conta solo quando arriva il giorno', () => {
    const days = [day('2027-01-12', null, null, whole('recupero'))]
    expect(totalBalance(buildLedger(days, 600, '2027-01-11'), 600)).toBe(600)
    expect(totalBalance(buildLedger(days, 600, '2027-01-12'), 600)).toBe(120)
  })

  it('permesso di 2 ore: uscita prevista alle 15:00 e saldo zero', () => {
    const d = day('2027-01-11', '08:15', null, { absence: { kind: 'permesso', minutes: 120 } })
    expect(dueMinutes(d)).toBe(360)
    expect(instantTime(expectedExit(d)!)).toBe('15:00')
    expect(dayResult({ ...d, clockOut: romeInstant('2027-01-11', '15:00') })?.balance).toBe(0)
  })

  it('lavoro in un giorno festivo: tutto straordinario', () => {
    const d = day('2027-01-06', '09:00', '13:00', { ...whole('festivita'), breakMinutes: 0 })
    expect(dayResult(d)).toMatchObject({ worked: 240, balance: 240 })
  })

  it('le assenze non sono giorni lavorati e non entrano nella media', () => {
    const rows = buildLedger([
      day('2027-01-11', '08:15', '17:15'), day('2027-01-12', null, null, whole('ferie')),
    ], 0)
    expect(summarize(rows)).toMatchObject({ days: 1, average: 495, balance: 15 })
  })

  it('conteggio annuale, con il futuro a parte', () => {
    const days = [
      day('2026-12-30', null, null, whole('ferie')),
      day('2027-01-04', null, null, whole('ferie')),
      day('2027-01-05', null, null, whole('ferie')),
      day('2027-01-11', '08:15', '15:00', { absence: { kind: 'permesso', minutes: 120 } }),
      day('2027-08-09', null, null, whole('ferie')),
    ]
    expect(absenceTotals(days, '2027', '2027-01-14')).toEqual({
      ferie: { days: 2, minutes: 0, planned: 1 }, permesso: { days: 0, minutes: 120, planned: 0 },
    })
  })
})

describe('stati della giornata', () => {
  const now = ms('2027-01-11', '10:00')
  it('assente, in attesa delle timbrature, incompleta', () => {
    const permit = { absence: { kind: 'permesso', minutes: 60 } } as const
    expect(dayStatus(day('2027-01-11', null, null, whole('ferie')), now)).toBe('absent')
    expect(dayStatus(day('2027-01-11', null, null, permit), now)).toBe('planned')
    expect(dayStatus(day('2027-01-08', null, null, permit), now)).toBe('missingIn')
    expect(homeState([day('2027-01-11', null, null, whole('ferie'))], '2027-01-11', now).kind).toBe('absent')
    const planned = homeState([day('2027-01-11', null, null, permit), day('2027-01-12', null, null, whole('ferie'))], '2027-01-11', now)
    expect(planned).toMatchObject({ kind: 'before', pending: [] })
    expect(planned.day?.absence?.minutes).toBe(60)
  })
})

describe('uscita anticipata fissata', () => {
  const d = day('2027-01-11', '08:15', null, { plannedEarlyMinutes: 30 })
  it('sposta orario e conto alla rovescia, non lo straordinario', () => {
    const live = liveShift(d, ms('2027-01-11', '16:00'))!
    expect([live.ordinary, live.exit].map(instantTime)).toEqual(['17:00', '16:30'])
    expect(live.remainingSeconds).toBe(1800)
    expect(live.earlyMark).toBeCloseTo(495 / 525, 5)
    expect(liveShift(d, ms('2027-01-11', '16:45'))).toMatchObject({ remainingSeconds: 0, overtimeMinutes: 0 })
    expect(liveShift(d, ms('2027-01-11', '17:10'))).toMatchObject({ overtimeMinutes: 10 })
  })
  it('segue le modifiche alla pausa e ignora anticipi impossibili', () => {
    expect(instantTime(targetExit({ ...d, breakMinutes: 0 })!)).toBe('15:45')
    expect(instantTime(targetExit({ ...d, plannedEarlyMinutes: 900 })!)).toBe('17:00')
  })
})

describe('orari per giorno e festività', () => {
  const settings = { schedule: defaultSchedule(480, 45), patronSaint: '06-29' }
  it('ogni giorno usa il proprio orario', () => {
    settings.schedule[4] = { targetMinutes: 360, breakMinutes: 0 }
    const friday = { ...day('2027-01-15', '08:00', null), ...dayDefaults('2027-01-15', settings) }
    expect(instantTime(expectedExit(friday)!)).toBe('14:00')
    expect(dayDefaults('2027-01-16', settings)).toEqual({ targetMinutes: 0, breakMinutes: 0, absence: null })
    expect(dayDefaults('2027-01-06', settings)).toMatchObject({ breakMinutes: 0, absence: { kind: 'festivita' } })
  })
  it('Pasqua di anni noti', () => {
    expect([2024, 2025, 2026, 2027, 2030, 2038].map(easter)).toEqual([
      '2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2030-04-21', '2038-04-25',
    ])
  })
  it('calendario nazionale e patrono', () => {
    expect(holidayName('2027-03-29', null)).toBe('Pasquetta')
    expect(holidayName('2027-10-04', null)).toBe('San Francesco')
    expect(holidayName('2025-10-04', null)).toBeNull()
    expect(holidayName('2027-06-29', null)).toBeNull()
    expect(holidayName('2027-06-29', '06-29')).toBe('Santo patrono')
    expect(holidayName('2027-01-11', null)).toBeNull()
    const year = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))
    expect(year.filter((d) => holidayName(d, null))).toHaveLength(13)
  })
})

describe('luce a Roma', () => {
  it.each([
    ['2027-01-14', '07:35', '17:02'], ['2027-06-21', '05:35', '20:48'], ['2027-10-15', '07:20', '18:28'],
  ])('%s: alba %s, tramonto %s (±6 minuti)', (date, up, down) => {
    const { sunrise, sunset } = sunTimes(date)
    expect(Math.abs(sunrise - ms(date, up)) / 60_000).toBeLessThan(6)
    expect(Math.abs(sunset - ms(date, down)) / 60_000).toBeLessThan(6)
  })
  it('fasi del cielo in inverno e in estate', () => {
    const at = (date: string, times: string[]) => times.map((t) => skyPhase(ms(date, t)))
    expect(at('2027-01-14', ['06:00', '07:45', '12:00', '16:30', '19:00'])).toEqual(['night', 'dawn', 'day', 'sunset', 'night'])
    expect(at('2027-06-21', ['06:00', '07:45', '19:00', '20:30'])).toEqual(['dawn', 'day', 'day', 'sunset'])
    expect(timeOf(sunTimes('2027-06-21').sunset)).toMatch(/^20:/)
  })
})

describe('validazione delle assenze', () => {
  const now = ms('2027-01-13', '12:00')
  const draft = (d: Partial<DayDraft>): DayDraft => ({
    date: '2027-01-12', inTime: '', outTime: '', breakMinutes: 45, targetMinutes: 480, absence: null, note: '', ...d,
  })
  it.each([
    ['ferie intere senza orari', whole('ferie'), null],
    ['ferie future', { ...whole('ferie'), date: '2027-08-09' }, null],
    ['permesso a ore in attesa', { absence: { kind: 'permesso', minutes: 120 } }, null],
    ['permesso a ore vuoto', { absence: { kind: 'permesso', minutes: 0 } }, /quante ore di permesso/],
    ['permesso che copre tutto', { absence: { kind: 'permesso', minutes: 480 } }, /Giornata intera/],
    ['lavoro senza orari', {}, /almeno/],
  ] as [string, Partial<DayDraft>, RegExp | null][])('%s', (_n, patch, expected) => {
    const result = validateDraft(draft(patch), [], now)
    if (expected) expect(result).toMatch(expected)
    else expect(result).toBeNull()
  })
})

describe('periodi in programma', () => {
  const settings = { schedule: defaultSchedule(480, 45), patronSaint: null }
  const mark = (dates: string[], kind: 'ferie' | 'riposo' | 'altro' = 'ferie', extra: Partial<WorkDay> = {}) =>
    dates.map((date) => day(date, null, null, { ...whole(kind), ...extra }))
  const spans = (days: WorkDay[], today = '2026-12-31') =>
    plannedPeriods(days, today, settings).map((p) => `${p.absence.kind} ${p.dates[0]} ${p.dates.at(-1)} ${p.dates.length}`)

  it('unisce i giorni separati solo da festivi e fine settimana', () => {
    // Il 6 è l'Epifania; il 9 e il 10 sono sabato e domenica.
    expect(spans(mark(['2027-01-04', '2027-01-05', '2027-01-07', '2027-01-08', '2027-01-11']))).toEqual([
      'ferie 2027-01-04 2027-01-11 5',
    ])
  })
  it('separa tipi, note e buchi lavorativi, e ignora il passato', () => {
    const days = [
      ...mark(['2026-12-30', '2027-01-04', '2027-01-05']),
      ...mark(['2027-01-07'], 'riposo'),
      ...mark(['2027-01-08'], 'altro', { note: 'Corso' }),
      ...mark(['2027-01-11'], 'altro', { note: 'Visita' }),
      ...mark(['2027-01-13', '2027-01-15']),
    ]
    expect(spans(days)).toEqual([
      'ferie 2027-01-04 2027-01-05 2', 'riposo 2027-01-07 2027-01-07 1', 'altro 2027-01-08 2027-01-08 1',
      'altro 2027-01-11 2027-01-11 1', 'ferie 2027-01-13 2027-01-13 1', 'ferie 2027-01-15 2027-01-15 1',
    ])
    expect(spans(days, '2027-01-14')).toEqual(['ferie 2027-01-15 2027-01-15 1'])
  })
})
