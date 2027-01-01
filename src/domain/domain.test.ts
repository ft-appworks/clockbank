import { describe, expect, it } from 'vitest'
import {
  buildLedger, formatBalance, formatBalanceShort, formatBalanceTiny, formatCountdown, totalBalance,
} from './balance'
import { daySpan } from './day-span'
import { simulateEarlyExit } from './early-exit'
import { rowsBetween, summarize, trend } from './stats'
import {
  addDays, addMonths, dateKeyOf, instantTime, monthDays, monthRange, romeInstant,
  toInstant, weekStart, weekdayIndex,
} from './time'
import { validateDraft, type DayDraft } from './validation'
import { dayResult, dayStatus, expectedExit, homeState, liveShift, type WorkDay } from './workday'

const at = (date: string, time: string) => romeInstant(date, time)!
const ms = (date: string, time: string, s = 0) => Date.parse(at(date, time)) + s * 1000

function day(date: string, inTime: string | null, outTime: string | null, extra: Partial<WorkDay> = {}): WorkDay {
  const next = inTime && outTime && outTime < inTime
  return {
    date,
    clockIn: inTime ? at(date, inTime) : null,
    clockOut: outTime ? at(next ? addDays(date, 1) : date, outTime) : null,
    breakMinutes: 45, targetMinutes: 480, absence: null, plannedEarlyMinutes: null, note: '',
    createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-01T00:00:00.000Z', deletedAt: null,
    ...extra,
  }
}

describe('uscita prevista', () => {
  it.each([
    ['07:30', '16:15'], ['08:00', '16:45'], ['08:15', '17:00'], ['08:30', '17:15'], ['09:00', '17:45'],
  ])('ingresso %s → uscita %s', (inTime, outTime) => {
    for (const date of ['2027-01-11', '2027-07-12']) {
      expect(instantTime(expectedExit(day(date, inTime, null))!)).toBe(outTime)
    }
  })

  it('tiene conto del salto dell’ora legale', () => {
    expect(instantTime(expectedExit(day('2027-03-27', '22:00', null))!)).toBe('07:45')
    expect(instantTime(expectedExit(day('2027-10-30', '22:00', null))!)).toBe('05:45')
  })
})

describe('saldo giornaliero', () => {
  it.each([
    ['2027-01-11', '08:15', '17:00', 45, 480, 480, 0],
    ['2027-01-11', '08:15', '17:15', 45, 480, 495, 15],
    ['2027-01-11', '08:15', '17:30', 45, 480, 510, 30],
    ['2027-01-11', '08:15', '16:45', 45, 480, 465, -15],
    ['2027-01-11', '08:15', '16:30', 45, 480, 450, -30],
    ['2027-01-11', '08:15', '16:15', 0, 480, 480, 0],
    ['2027-01-11', '08:15', '17:00', 60, 480, 465, -15],
    ['2027-01-11', '09:00', '13:00', 0, 240, 240, 0],
    ['2027-01-16', '09:00', '13:00', 0, 0, 240, 240],
    ['2027-01-11', '22:00', '06:45', 45, 480, 480, 0],
    ['2027-03-27', '22:00', '06:45', 45, 480, 420, -60],
    ['2027-10-30', '22:00', '06:45', 45, 480, 540, 60],
  ])('%s %s-%s pausa %i dovute %i → lavorati %i, saldo %i',
    (date, i, o, breakMinutes, targetMinutes, worked, balance) => {
      expect(dayResult(day(date, i, o, { breakMinutes, targetMinutes }))).toMatchObject({ worked, balance })
    })

  it('non conta lavoro negativo se la presenza è più breve della pausa', () => {
    expect(dayResult(day('2027-01-11', '08:15', '08:45'))).toMatchObject({ worked: 0, balance: -480 })
  })

  it('una giornata incompleta non produce risultati', () => {
    expect(dayResult(day('2027-01-11', '08:15', null))).toBeNull()
    expect(dayResult(day('2027-01-11', null, '17:00'))).toBeNull()
  })

  it('ignora i secondi', () => {
    const d = day('2027-01-11', '08:15', null)
    d.clockIn = toInstant(ms('2027-01-11', '08:15', 45))
    d.clockOut = toInstant(ms('2027-01-11', '17:00', 10))
    expect(dayResult(d)?.balance).toBe(0)
  })
})

describe('banca ore', () => {
  const days = [
    day('2027-01-11', '08:15', '17:15'),
    day('2027-01-12', '08:15', '16:30'),
    day('2027-01-13', '08:15', null),
    day('2027-01-14', '08:15', '17:45'),
  ]

  it('calcola il progressivo saltando le giornate incomplete', () => {
    const ledger = buildLedger(days, 60)
    expect(ledger.map((r) => r.running)).toEqual([75, 45, 45, 90])
    expect(totalBalance(ledger, 60)).toBe(90)
  })

  it('correggere una giornata aggiorna tutte le successive', () => {
    const fixed = days.map((d) => (d.date === '2027-01-12' ? day(d.date, '08:15', '17:00') : d))
    expect(buildLedger(fixed, 60).map((r) => r.running)).toEqual([75, 75, 75, 120])
  })

  it('non dipende dall’ordine di inserimento e ignora le giornate eliminate', () => {
    const extra = day('2027-01-10', '08:15', '20:00', { deletedAt: '2027-01-12T00:00:00.000Z' })
    expect(totalBalance(buildLedger([...days].reverse().concat(extra), 60), 60)).toBe(90)
  })

  it('senza giornate vale il saldo iniziale: i giorni vuoti non creano debito', () => {
    expect(totalBalance(buildLedger([], -75), -75)).toBe(-75)
  })

  it('prosegue al cambio di mese e anno', () => {
    const ledger = buildLedger(
      [day('2026-12-31', '08:15', '17:30'), day('2027-01-04', '08:15', '16:45'), day('2027-02-01', '08:15', '17:15')], 0,
    )
    expect(ledger.map((r) => r.running)).toEqual([30, 15, 30])
  })

  it('formatta i saldi', () => {
    expect([155, -75, 0, 5].map(formatBalance)).toEqual(['+2h 35min', '-1h 15min', '0h 00min', '+0h 05min'])
    expect([15, -30, 0, -75].map(formatBalanceShort)).toEqual(['+15 min', '-30 min', '0 min', '-1h 15min'])
    expect([15, -75, 0].map(formatBalanceTiny)).toEqual(['+15', '-1:15', '0'])
    expect([8870, 65, 0].map(formatCountdown)).toEqual(['2h 27min 50s', '1min 05s', '0min 00s'])
  })
})

describe('esci prima', () => {
  it('simula senza toccare il saldo, e l’uscita reale sottrae una volta sola', () => {
    const today = day('2027-01-11', '08:15', null)
    const sim = simulateEarlyExit({
      ordinary: expectedExit(today)!, balance: 90, minutes: 30, nowMs: ms('2027-01-11', '10:00'),
    })
    expect(instantTime(sim.ordinary)).toBe('17:00')
    expect(instantTime(sim.early)).toBe('16:30')
    expect(sim).toMatchObject({ residual: 60, overdrawn: false, passed: false })
    expect(totalBalance(buildLedger([today], 90), 90)).toBe(90)
    expect(totalBalance(buildLedger([day('2027-01-11', '08:15', '16:30')], 90), 90)).toBe(60)
  })

  it('avvisa se i minuti non bastano o l’orario è passato', () => {
    const ordinary = at('2027-01-11', '17:00')
    expect(simulateEarlyExit({ ordinary, balance: 10, minutes: 30, nowMs: ms('2027-01-11', '16:45') }))
      .toMatchObject({ residual: -20, overdrawn: true, passed: true })
  })
})

describe('turno in corso', () => {
  const d = day('2027-01-11', '08:15', null)

  it('conto alla rovescia, avanzamento e straordinario', () => {
    expect(liveShift(d, ms('2027-01-11', '14:32', 10))).toMatchObject({ remainingSeconds: 8870, overtimeMinutes: 0 })
    expect(liveShift(d, ms('2027-01-11', '14:32', 10))!.progress).toBeCloseTo(0.7184, 3)
    expect(liveShift(d, ms('2027-01-11', '17:12', 30))).toMatchObject({
      remainingSeconds: 0, overtimeMinutes: 12, progress: 1,
    })
  })

  it('dopo 16 ore diventa un’uscita dimenticata', () => {
    expect(dayStatus(d, ms('2027-01-12', '00:15'))).toBe('running')
    expect(dayStatus(d, ms('2027-01-12', '00:16'))).toBe('missingOut')
  })

  it('stato della Home', () => {
    const now = ms('2027-01-12', '08:00')
    expect(homeState([], '2027-01-12', now).kind).toBe('before')
    const forgotten = homeState([d], '2027-01-12', now)
    expect(forgotten).toMatchObject({ kind: 'before', day: null })
    expect(forgotten.pending).toHaveLength(1)
    const night = day('2027-01-11', '22:00', null)
    expect(homeState([night], '2027-01-12', ms('2027-01-12', '05:00'))).toMatchObject({ kind: 'running', day: night })
    const closed = day('2027-01-11', '22:00', '06:45')
    expect(homeState([closed], '2027-01-12', now)).toMatchObject({ kind: 'before', closedOvernight: closed })
    expect(homeState([day('2027-01-12', null, '07:30')], '2027-01-12', now).kind).toBe('incomplete')
  })
})

describe('statistiche', () => {
  const ledger = buildLedger([
    day('2026-12-31', '08:15', '17:30'),
    day('2027-01-04', '08:15', '17:15'),
    day('2027-01-05', '08:15', '16:30'),
    day('2027-01-06', '08:15', null),
    day('2027-01-11', '08:15', '17:45'),
  ], 60)

  it('riepiloga il mese', () => {
    const { from, to } = monthRange('2027-01')
    expect(summarize(rowsBetween(ledger, from, to))).toEqual({
      days: 3, worked: 495 + 450 + 525, overtime: 60, deficit: -30, balance: 30, average: 490,
    })
  })

  it('andamento con punto di partenza del periodo', () => {
    expect(trend(ledger, null).map((p) => p.balance)).toEqual([90, 105, 75, 120])
    expect(trend(ledger, '2027-01-05')).toEqual([
      { date: '2027-01-05', balance: 75, change: -30 },
      { date: '2027-01-11', balance: 120, change: 45 },
    ])
    expect(trend(ledger, '2027-01-08')[0]).toEqual({ date: '2027-01-08', balance: 75, change: null })
    expect(trend([], null)).toEqual([])
  })
})

describe('calendario e fuso', () => {
  it('usa sempre il giorno di Roma', () => {
    expect(dateKeyOf(Date.parse('2027-01-10T23:30Z'))).toBe('2027-01-11')
    expect(dateKeyOf(Date.parse('2027-07-10T22:30Z'))).toBe('2027-07-11')
  })

  it('settimane e mesi', () => {
    expect(weekStart('2027-01-01')).toBe('2026-12-28')
    expect(weekdayIndex('2027-01-11')).toBe(0)
    expect(addMonths('2027-01', -1)).toBe('2026-12')
    expect(monthDays('2028-02')).toHaveLength(29)
  })

  it('riconosce gli orari inesistenti e le date sbagliate', () => {
    expect(romeInstant('2027-03-28', '02:30')).toBeNull()
    expect(romeInstant('2027-02-30', '08:00')).toBeNull()
    expect(romeInstant('2027-01-11', '24:00')).toBeNull()
    expect(romeInstant('2027-03-28', '03:00')).toBe('2027-03-28T01:00Z')
    // Ora ripetuta: vale la seconda, già in ora solare.
    expect(romeInstant('2027-10-31', '02:30')).toBe('2027-10-31T01:30Z')
  })
})

describe('validazione manuale', () => {
  const now = ms('2027-01-13', '12:00')
  const draft = (d: Partial<DayDraft>): DayDraft => ({
    date: '2027-01-12', inTime: '08:15', outTime: '17:00', breakMinutes: 45, targetMinutes: 480, absence: null, note: '', ...d,
  })
  it.each([
    ['valida', {}, null],
    ['notturna', { inTime: '22:00', outTime: '06:45' }, null],
    ['solo ingresso', { outTime: '' }, null],
    ['solo uscita', { inTime: '' }, null],
    ['vuota', { inTime: '', outTime: '' }, /almeno/],
    ['orari uguali', { outTime: '08:15' }, /diversa/],
    ['troppo lunga', { outTime: '07:15' }, /23h 00min/],
    ['ingresso futuro', { date: '2027-01-14' }, /ingresso non può essere nel futuro/],
    ['uscita futura', { date: '2027-01-13' }, /uscita non può essere nel futuro/],
    ['pausa eccessiva', { breakMinutes: 300 }, /pausa/],
    ['ore dovute eccessive', { targetMinutes: 1000 }, /ore dovute/],
    ['data errata', { date: '' }, /data/],
  ])('%s', (_name, patch, expected) => {
    const result = validateDraft(draft(patch), [], now)
    if (expected === null) expect(result).toBeNull()
    else expect(result).toMatch(expected)
  })

  it('blocca le sovrapposizioni con il turno notturno precedente', () => {
    const night = day('2027-01-11', '22:00', '06:45')
    expect(validateDraft(draft({ inTime: '06:00', outTime: '14:00' }), [night], now)).toMatch(/lunedì 11 gennaio \(22:00 - 06:45\)/)
    expect(validateDraft(draft({ inTime: '06:45', outTime: '14:00' }), [night], now)).toBeNull()
  })
})

describe('barra della giornata', () => {
  const now = ms('2027-01-12', '12:00')
  const span = (patch: Partial<WorkDay>) => daySpan(day('2027-01-11', '08:00', '17:00', patch), now)!
  it('dalle 5 alle 23, con punti fermi ai bordi', () => {
    expect(span({}).left).toBeCloseTo((3 / 18) * 100)
    expect(span({}).width).toBeCloseTo(50)
    expect(span({ clockOut: null }).width).toBe(3)
    expect(daySpan(day('2027-01-11', null, null), now)).toBeNull()
    const night = span({ clockIn: romeInstant('2027-01-11', '22:30'), clockOut: romeInstant('2027-01-12', '06:00') })
    expect(night.left + night.width).toBe(100)
  })
})
