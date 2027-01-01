import { afterEach, describe, expect, it as test } from 'vitest'
import { holidayName } from '../domain/holidays'
import {
  formatFullDay, formatLongDay, formatMonth, formatMonthDay, inSentence, monthNames, weekdayNames,
} from '../domain/time'
import { en } from './en'
import { setLanguage, t } from './index'
import { it } from './it'

/** Ogni testo del dizionario; le funzioni vengono provate con argomenti di esempio. */
function texts(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]]
  if (typeof node === 'function') {
    return [1, 3].map((n) => [`${path}(${n})`, String(node(...Array.from({ length: node.length }, () => n)))] )
  }
  return Object.entries(node as object).flatMap(([key, value]) => texts(value, path ? `${path}.${key}` : key))
}

// Parole uguali nelle due lingue, o prive di significato linguistico.
const SAME = /^(nav\.home|settings\.backgrounds\.plain|settings\.iosSteps\.\d\.\d|absences\.\w+\.letter|stats\.weekInitials\.\d|home\.remaining\.\d|editor\.worked\.\d)$/

describe('dizionari', () => {
  // Le funzioni ricevono numeri anche dove si aspettano nomi: basta che abbiano toLowerCase.
  Object.defineProperty(Number.prototype, 'toLowerCase', { value() { return String(this) }, configurable: true })
  const italian = texts(it)
  const english = new Map(texts(en))

  test('stesse chiavi e nessun testo vuoto o non tradotto', () => {
    expect([...english.keys()]).toEqual(italian.map(([key]) => key))
    const untranslated = italian.filter(([key, text]) => !SAME.test(key) && english.get(key) === text)
    expect(untranslated).toEqual([])
    for (const [key, text] of [...italian, ...english]) {
      if (!SAME.test(key)) expect(text.trim(), key).not.toBe('')
      expect(text, key).not.toMatch(/undefined|NaN|\[object/)
    }
  })
})

describe('date e nomi seguono la lingua', () => {
  afterEach(() => setLanguage('it'))
  test('italiano', () => {
    expect(formatLongDay('2027-01-14')).toBe('Giovedì 14 gennaio')
    expect(inSentence(formatFullDay('2027-01-14'))).toBe('giovedì 14 gennaio 2027')
    expect(formatMonthDay('06-29')).toBe('29 giugno')
    expect(holidayName('2027-01-06', null)).toBe('Epifania')
    expect(weekdayNames()[0]).toBe('Lunedì')
  })
  test('inglese', () => {
    setLanguage('en')
    expect(formatLongDay('2027-01-14')).toMatch(/^Thursday,? 14 January$/)
    expect(inSentence(formatFullDay('2027-01-14'))).toMatch(/^Thursday,? 14 January 2027$/)
    expect(formatMonth('2027-01')).toBe('January 2027')
    expect(formatMonthDay('06-29')).toBe('29 June')
    expect(holidayName('2027-01-06', null)).toBe('Epiphany')
    expect(weekdayNames()).toHaveLength(7)
    expect(monthNames()[11]).toBe('December')
    expect(t.home.punchIn).toBe('Clock in')
  })
})

test('frasi composte corrette con ogni mese, giorno e quantità', () => {
  setLanguage('it')
  expect(it.home.othersPending(1)).toBe(" (e un'altra da completare)")
  expect(it.home.othersPending(2)).toBe(' (e altre 2 da completare)')
  expect(it.restore.onDevice(1)).toBe("Sul telefono ora ce n'è 1.")
  expect(it.schedule.dueOn('Domenica')).toBe('Ore dovute di domenica')
  expect(it.history.emptyMonth('agosto 2027')).toBe('Nessuna timbratura in agosto 2027.')
  expect(it.history.weekOf('11 gen')).toBe('Settimana da lunedì 11 gen')
})
