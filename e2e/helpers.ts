import type { Page } from '@playwright/test'
import { defaultSchedule } from '../src/domain/schedule'
import { addDays, romeInstant } from '../src/domain/time'
import type { Absence } from '../src/domain/workday'

export interface SeedDay {
  date: string
  in?: string
  out?: string
  breakMinutes?: number
  targetMinutes?: number
  absence?: Absence
  early?: number
  note?: string
}

/** Istante di Roma da usare come orologio simulato. */
export const rome = (date: string, time: string, seconds = 0) =>
  Date.parse(romeInstant(date, time)!) + seconds * 1000

/** Apre l'app a un orario preciso con le giornate indicate già registrate. */
export async function openApp(
  page: Page,
  now: number,
  { days = [], settings = {}, route = '' }: { days?: SeedDay[]; settings?: object; route?: string } = {},
) {
  await page.clock.install({ time: now })
  await page.goto('/')
  await page.locator('h1').first().waitFor()
  const records = days.map((d) => ({
    date: d.date,
    clockIn: d.in ? romeInstant(d.date, d.in) : null,
    clockOut: d.out ? romeInstant(d.in && d.out < d.in ? addDays(d.date, 1) : d.date, d.out) : null,
    breakMinutes: d.breakMinutes ?? 45,
    targetMinutes: d.targetMinutes ?? 480,
    absence: d.absence ?? null,
    plannedEarlyMinutes: d.early ?? null,
    note: d.note ?? '',
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    deletedAt: null,
  }))
  await page.evaluate(
    async ({ records, settings, schedule }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('clockbank-db')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const tx = database.transaction(['days', 'settings'], 'readwrite')
      records.forEach((r) => tx.objectStore('days').put(r))
      tx.objectStore('settings').put({
        id: 'main', schedule, patronSaint: null, background: 'sky', initialBalance: 0, theme: 'auto',
        language: 'it', exitAlert: true, lastBackupAt: new Date(Date.now()).toISOString(), onboarded: true,
        calendarReminder: null, ...settings,
      })
      await new Promise((resolve) => { tx.oncomplete = resolve })
      database.close()
    },
    { records, settings, schedule: defaultSchedule(480, 45) },
  )
  await page.goto(`/#/${route}`)
  await page.reload()
  await page.getByRole('navigation').waitFor()
}

export const SAMPLE: SeedDay[] = [
  ...['01', '02', '03', '04', '07', '09', '10', '11', '14', '15', '16', '17', '18', '21', '22', '23', '28', '29', '30'].map(
    (d, i) => ({ date: `2026-12-${d}`, in: '08:15', out: ['17:10', '17:30', '16:45', '17:00', '17:25', '16:30'][i % 6]! }),
  ),
  { date: '2027-01-04', in: '08:15', out: '17:15' },
  { date: '2027-01-05', in: '08:15', out: '16:30', note: 'Visita medica nel pomeriggio' },
  { date: '2027-01-07', in: '08:30', out: '17:15' },
  { date: '2027-01-08', in: '08:15' },
  { date: '2027-01-09', in: '09:00', out: '12:00', breakMinutes: 0, targetMinutes: 0, note: 'Sabato, inventario' },
  { date: '2027-01-11', in: '08:15', out: '17:45' },
  { date: '2027-01-12', in: '08:00', out: '16:20' },
  { date: '2027-01-13', in: '08:15', out: '17:05' },
]

/**
 * Imita la regola dell'iPhone: un campo data o ora con aspetto nativo riceve larghezza e altezza
 * proprie, qualunque sia lo stile assegnato. Restituisce quanti campi la subiscono.
 */
export const forceIphoneFields = (page: Page) =>
  page.evaluate(() => {
    const native = [...document.querySelectorAll<HTMLInputElement>('input[type=date], input[type=time]')]
      .filter((input) => getComputedStyle(input).appearance !== 'none')
    for (const input of native) {
      Object.assign(input.style, {
        width: input.type === 'date' ? '178px' : '110px', boxSizing: 'content-box', minHeight: '0', height: '31px',
      })
    }
    return native.length
  })

/** Testi e comandi che escono dal pannello aperto, o dallo schermo se non ce n'è uno. */
export const overflowing = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector('dialog') ?? document.querySelector('main')!
    const { left, right } = root.getBoundingClientRect()
    return [...root.querySelectorAll<HTMLElement>('input, select, textarea, button, p, h1, h2, li, a, dd')]
      .filter((e) => !e.closest('.sr-only') && e.getBoundingClientRect().width > 0)
      .filter((e) => {
        const box = e.getBoundingClientRect()
        return box.left < left || box.right > Math.min(right, innerWidth) + 0.5 || e.scrollWidth > e.clientWidth + 1
      })
      .map((e) => `${e.tagName} ${(e.getAttribute('aria-label') || e.innerText || (e as HTMLInputElement).type || '').slice(0, 40)}`)
  })
