import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { en } from '../src/i18n/en'
import { it as italian } from '../src/i18n/it'
import {
  forceIphoneFields, openApp, overflowing, rome, SAMPLE, type SeedDay,
} from './helpers'

/** Ogni test fallisce se la pagina produce errori (compresi i blocchi di sicurezza CSP). */
const test = base.extend<{ noErrors: void }>({
  noErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})

const DAY = '2027-01-14'
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
const total = (page: Page) => page.getByTestId('total')
const goTo = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name }).click()
const jumpTo = async (page: Page, target: number) => {
  const now = await page.evaluate(() => Date.now())
  await page.clock.fastForward(target - now)
}

test('primo avvio: impostazioni iniziali e arrivo in Home', async ({ page }, info) => {
  await page.clock.install({ time: rome(DAY, '08:00') })
  await page.goto('/')
  if (info.project.name === 'iphone') {
    await expect(page.getByText('Aggiungi alla schermata Home')).toBeVisible()
    await button(page, 'Continua comunque nel browser').click()
  }
  await page.getByLabel('Banca ore già accumulata, ore').fill('1')
  await page.getByLabel('Banca ore già accumulata, minuti').fill('15')
  await button(page, 'In negativo (-)').click()
  await button(page, 'Inizia').click()
  await expect(total(page)).toHaveText('-1h 15min')
  await page.reload()
  await expect(button(page, 'Timbra entrata')).toBeVisible()
})

test('giornata completa con chiusura e riapertura durante il turno', async ({ page }) => {
  await openApp(page, rome(DAY, '08:15', 20))
  await button(page, 'Timbra entrata').click()
  await expect(page.getByTestId('hero-time')).toHaveText('17:00')
  await expect(page.getByTestId('status')).toHaveText('In servizio')

  await page.reload()
  await expect(page.getByTestId('hero-time')).toHaveText('17:00')
  await jumpTo(page, rome(DAY, '14:32', 9))
  await expect(page.getByTestId('countdown')).toContainText('2h 27min')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '71')

  await jumpTo(page, rome(DAY, '17:15', 30))
  await expect(page.getByTestId('overtime')).toHaveText('+15 min di straordinario')
  await expect(button(page, 'Esci prima')).toHaveCount(0)
  await expect(total(page)).toHaveText('0h 00min')
  await button(page, 'Timbra uscita').click()
  await expect(button(page, 'Giornata completata')).toBeDisabled()
  await expect(total(page)).toHaveText('+0h 15min')

  await goTo(page, 'Storico')
  await expect(page.getByTestId(`day-${DAY}`)).toContainText('08:15 - 17:15')
  await expect(page.getByTestId(`day-${DAY}`)).toContainText('+15 min')
})

test('doppio tocco: una sola timbratura, e si può annullare', async ({ page }) => {
  await openApp(page, rome(DAY, '08:15'))
  await button(page, 'Timbra entrata').dblclick()
  await expect(button(page, 'Timbra uscita')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Annulla').click()
  await expect(button(page, 'Timbra entrata')).toBeVisible()
})

/**
 * Safari colora la fascia della Dynamic Island con lo sfondo dell'elemento fisso che trova a 4 punti dal
 * bordo alto, e tiene quel colore finché l'elemento resta nella pagina. Ignora ciò che sta dietro alla pagina,
 * come il cielo, e in mancanza d'altro usa il colore di fondo.
 */
test('avviso: non tinge la fascia in alto dell’iPhone', async ({ page }) => {
  const fixedOnTop = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) =>
    getComputedStyle(e).position === 'fixed' && !(Number(getComputedStyle(e).zIndex) < 0) &&
    e.getBoundingClientRect().top < innerHeight / 2).length)
  await openApp(page, rome(DAY, '08:15'))
  expect(await fixedOnTop()).toBe(0)
  const [back, top] = await page.evaluate(() => {
    document.body.style.outlineColor = 'var(--sky-top)'
    const { backgroundColor, outlineColor } = getComputedStyle(document.body)
    return [backgroundColor, outlineColor]
  })
  expect(back).toBe(top)
  await button(page, 'Timbra entrata').click()
  const highest = await page.locator('.toast-in').evaluate((toast: HTMLElement) => {
    toast.style.animation = 'none'
    toast.getBoundingClientRect()
    toast.style.animation = ''
    const [entrance] = toast.getAnimations()
    entrance!.pause()
    const tops = [0, 60, 120, 180, 239].map((time) => {
      entrance!.currentTime = time
      return toast.getBoundingClientRect().top
    })
    entrance!.finish()
    return Math.min(...tops)
  })
  expect(highest).toBeGreaterThan(4)
  await page.clock.runFor(11_000)
  await expect(page.locator('.toast-in')).toHaveCount(0)
  expect(await fixedOnTop()).toBe(0)
})

test('Ticket: la pagina inizia con lo stesso colore della fascia in alto dell’iPhone', async ({ page }) => {
  for (const [time, theme] of [['07:50', 'light'], ['12:30', 'light'], ['21:30', 'light'], ['12:30', 'dark']] as const) {
    await openApp(page, rome(DAY, time), { settings: { background: 'plain', theme } })
    await expect(page.locator('html')).toHaveAttribute('data-look', 'ticket')
    const width = page.viewportSize()!.width
    const row = (await page.screenshot({ clip: { x: 0, y: 0, width, height: 1 }, animations: 'disabled' })).toString('base64')
    const difference = await page.evaluate(async (png) => {
      const image = new Image()
      image.src = `data:image/png;base64,${png}`
      await image.decode()
      const context = Object.assign(document.createElement('canvas'), { width: image.width, height: 1 }).getContext('2d')!
      context.drawImage(image, 0, 0)
      const band = getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.map(Number)
      // Senza l'ultima colonna: su uno schermo largo 1081,5 punti è mescolata con il bianco fuori dalla pagina.
      return Math.max(...context.getImageData(0, 0, image.width - 1, 1).data.map((v, i) => (i % 4 === 3 ? 0 : Math.abs(v - band[i % 4]!))))
    }, row)
    expect(difference, `${time}, ${theme}`).toBeLessThanOrEqual(3)
  }
})

test("uscita subito dopo l'ingresso: chiede conferma", async ({ page }) => {
  await openApp(page, rome(DAY, '08:25'), { days: [{ date: DAY, in: '08:15' }] })
  await button(page, 'Timbra uscita').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla' }).click()
  await expect(page.getByTestId('status')).toHaveText('In servizio')
  await button(page, 'Timbra uscita').click()
  await button(page, 'Sì, timbra uscita').click()
  await expect(button(page, 'Giornata completata')).toBeVisible()
})

test("ora del telefono corretta all'indietro: il pulsante risponde ancora", async ({ page }) => {
  await openApp(page, rome(DAY, '09:15'))
  await button(page, 'Timbra entrata').click()
  await expect(page.getByText('Ingresso registrato alle 09:15')).toBeVisible()
  await page.clock.setSystemTime(rome(DAY, '08:15'))
  await page.clock.runFor(2000)
  await button(page, 'Timbra uscita').click()
  await expect(page.getByRole('dialog')).toContainText("Timbrare già l'uscita?")
})

test('turno che termina dopo la mezzanotte', async ({ page }) => {
  await openApp(page, rome(DAY, '22:00'))
  await button(page, 'Timbra entrata').click()
  await expect(page.getByText('Ingresso registrato alle 22:00')).toBeVisible()
  await jumpTo(page, rome('2027-01-15', '06:45', 5))
  await expect(page.getByTestId('status')).toHaveText('In servizio')
  await button(page, 'Timbra uscita').click()
  await expect(page.getByText('Turno di ieri chiuso alle 06:45')).toBeVisible()
  await expect(button(page, 'Timbra entrata')).toBeVisible()
  await expect(total(page)).toHaveText('0h 00min')
  await goTo(page, 'Storico')
  await expect(page.getByTestId(`day-${DAY}`)).toContainText('22:00 - 06:45 (+1)')
})

test('uscita dimenticata: non altera il saldo e si completa dalla Home', async ({ page }) => {
  await openApp(page, rome(DAY, '08:00'), {
    days: [{ date: '2027-01-12', in: '08:15', out: '17:30' }, { date: '2027-01-13', in: '08:15' }],
  })
  await expect(total(page)).toHaveText('+0h 30min')
  await expect(button(page, 'Timbra entrata')).toBeVisible()
  await button(page, /Mer 13 gen: manca l'uscita/).click()
  await page.getByLabel('Uscita').fill('16:45')
  await expect(page.getByRole('dialog')).toContainText('Lavorate 7h 45min')
  await button(page, 'Salva').click()
  await expect(total(page)).toHaveText('+0h 15min')
  await expect(page.getByText(/manca l'uscita/)).toHaveCount(0)
})

test('ingresso dimenticato: registra solo l’uscita e completa dopo', async ({ page }) => {
  await openApp(page, rome(DAY, '17:15'))
  await button(page, 'Ingresso dimenticato?').click()
  await button(page, "Registra solo l'uscita adesso").click()
  await expect(page.getByTestId('status')).toHaveText('Da completare')
  await expect(total(page)).toHaveText('0h 00min')
  await button(page, 'Completa giornata').click()
  await page.getByLabel('Ingresso').fill('08:15')
  await button(page, 'Salva').click()
  await expect(total(page)).toHaveText('+0h 15min')
})

test('esci prima: simula senza toccare il saldo, poi conta una volta sola', async ({ page }) => {
  await openApp(page, rome(DAY, '10:00'), {
    days: [{ date: DAY, in: '08:15' }], settings: { initialBalance: 90 },
  })
  await button(page, 'Esci prima').click()
  await button(page, '30').click()
  await expect(page.getByTestId('early-exit')).toHaveText('16:30')
  await expect(page.getByTestId('residual')).toHaveText('+1h 00min')
  await button(page, 'Altro').click()
  await page.getByLabel('Minuti da usare, ore').fill('2')
  await page.getByLabel('Minuti da usare, minuti').fill('0')
  await expect(page.getByText('il saldo andrebbe in negativo')).toBeVisible()
  await button(page, 'Chiudi').click()
  await expect(total(page)).toHaveText('+1h 30min')
  await jumpTo(page, rome(DAY, '16:30', 10))
  await button(page, 'Timbra uscita').click()
  await expect(total(page)).toHaveText('+1h 00min')
})

test('pausa diversa per la giornata in corso', async ({ page }) => {
  await openApp(page, rome(DAY, '10:00'), { days: [{ date: DAY, in: '08:15' }] })
  await button(page, /Pausa.*45 min/).click()
  await page.getByRole('dialog').getByRole('button', { name: '0', exact: true }).click()
  await button(page, 'Salva').click()
  await expect(page.getByTestId('hero-time')).toHaveText('16:15')

  // Oltre il massimo di 4 ore il campo si ferma: si salva ciò che si vede.
  await button(page, /Pausa.*0 min/).click()
  await button(page, 'Altro').click()
  await page.getByLabel('Pausa pranzo, ore').fill('4')
  await page.getByLabel('Pausa pranzo, minuti').fill('30')
  await expect(page.getByRole('dialog')).toContainText('240 minuti: uscita prevista alle 20:15')
  await button(page, 'Salva').click()
  await expect(page.getByTestId('hero-time')).toHaveText('20:15')
})

test('modificare un giorno passato ricalcola i progressivi successivi', async ({ page }) => {
  const days: SeedDay[] = [
    { date: '2027-01-11', in: '08:15', out: '17:15' },
    { date: '2027-01-12', in: '08:15', out: '16:30' },
    { date: '2027-01-13', in: '08:15', out: '17:45' },
  ]
  await openApp(page, rome(DAY, '08:00'), { days, route: 'storico' })
  const last = page.getByTestId('day-2027-01-13')
  await expect(last).toContainText('+0h 30min')
  await page.getByTestId('day-2027-01-12').click()
  await page.getByLabel('Uscita').fill('17:00')
  await button(page, 'Salva').click()
  await expect(last).toContainText('+1h 00min')

  await page.getByTestId('day-2027-01-11').click()
  await button(page, 'Elimina').click()
  await expect(last).toContainText('+0h 45min')
  await button(page, 'Annulla').click()
  await expect(last).toContainText('+1h 00min')
})

test('aggiunta manuale: errori spiegati, notte riconosciuta, data già presente', async ({ page }) => {
  await openApp(page, rome(DAY, '12:00'), {
    days: [{ date: '2027-01-12', in: '08:15', out: '17:00' }], route: 'storico',
  })
  await button(page, 'Aggiungi').click()
  await page.getByLabel('Data').fill('2027-01-12')
  await expect(button(page, 'Salva')).toBeDisabled()
  await button(page, 'Apri la giornata esistente').click()
  await expect(page.getByRole('dialog')).toContainText('Martedì 12 gennaio 2027')
  await button(page, 'Chiudi').click()

  await button(page, 'Aggiungi').click()
  await page.getByLabel('Data').fill('2027-01-13')
  await page.getByLabel('Ingresso').fill('08:15')
  await page.getByLabel('Uscita').fill('08:15')
  await button(page, 'Salva').click()
  await expect(page.getByRole('alert')).toContainText("diversa dall'ingresso")
  await page.getByLabel('Ingresso').fill('22:00')
  await page.getByLabel('Uscita').fill('06:45')
  await expect(page.getByText('+1 giorno')).toBeVisible()
  await button(page, 'Salva').click()
  await expect(page.getByTestId('day-2027-01-13')).toContainText('(+1)')
})

test('modifica di una giornata: "Salva" sempre visibile, conferma prima di perdere le modifiche', async ({ page }) => {
  await openApp(page, rome(DAY, '18:00'), { days: SAMPLE, route: 'storico' })
  const open = () => page.getByTestId('day-2027-01-13').click()
  const note = page.getByLabel('Note')
  await open()
  await expect(button(page, 'Salva')).toBeInViewport({ ratio: 1 })
  await button(page, 'Chiudi').click()
  await expect(page.getByRole('dialog')).toHaveCount(0) // Nessuna modifica, nessuna domanda.

  await open()
  await note.fill('Riunione')
  await page.mouse.click(200, 5) // Un tocco fuori dal pannello.
  await button(page, 'Continua a modificare').click()
  await expect(note).toHaveValue('Riunione')
  await button(page, 'Chiudi').click()
  await button(page, 'Esci senza salvare').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await open()
  await expect(note).toHaveValue('')
})

test('il mese scelto nello Storico resta quando cambi sezione', async ({ page }) => {
  await openApp(page, rome(DAY, '18:00'), { days: SAMPLE, route: 'storico' })
  await button(page, 'Mese precedente').click()
  await goTo(page, 'Home')
  await goTo(page, 'Storico')
  await expect(page.getByTestId('day-2026-12-30')).toBeVisible()
})

test('filtri per mese e anno: i saldi progressivi non cambiano', async ({ page }) => {
  await openApp(page, rome(DAY, '08:00'), { days: SAMPLE, route: 'storico' })
  await page.getByLabel('Mese', { exact: true }).selectOption('12')
  await page.getByLabel('Anno', { exact: true }).selectOption('2026')
  await expect(page.getByTestId('day-2026-12-30')).toContainText('+1h 10min')
  await button(page, 'Mese successivo').click()
  await expect(page.getByTestId('day-2027-01-04')).toContainText('+1h 25min')
  await page.getByRole('group', { name: 'Raggruppa per' }).getByRole('button', { name: 'Mese' }).click()
  await button(page, 'Anno precedente').click()
  await expect(button(page, /Dicembre/)).toContainText('19 giorni')
})

test('statistiche: valori, calendario e grafico', async ({ page }) => {
  await openApp(page, rome(DAY, '14:32'), {
    days: [...SAMPLE, { date: DAY, in: '08:15' }], route: 'statistiche',
  })
  await expect(page.getByTestId('stats-total')).toHaveText('+4h 20min')
  for (const [label, value] of [
    ['Ore di questa settimana', '24h 25min'], ['Ore lavorate', '51h 10min'], ['Giorni lavorati', '7'],
    ['Straordinari', '+4h 05min'], ['Ore in negativo', '-0h 55min'], ['Saldo mensile', '+3h 10min'],
    ['Media giornaliera', '7h 19min'],
  ] as const) {
    await expect(page.getByText(label, { exact: true }).locator('xpath=following-sibling::p')).toHaveText(value)
  }
  await expect(button(page, 'Martedì 5 gennaio: -0h 30min')).toBeVisible()
  await expect(button(page, 'Venerdì 8 gennaio: incompleta')).toBeVisible()
  await page.getByRole('img', { name: /Andamento della banca ore/ }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('status')).toContainText('+4h 20min')
  await page.getByText('Mostra come tabella').click()
  await expect(page.getByRole('table')).toContainText('Mer 13 gen')
  await button(page, 'Martedì 5 gennaio: -0h 30min').click()
  await expect(page.getByLabel('Note')).toHaveValue('Visita medica nel pomeriggio')
})

test('orario settimanale: vale da ora in poi e preserva lo storico', async ({ page }) => {
  await openApp(page, rome(DAY, '08:00'), {
    days: [{ date: '2027-01-13', in: '08:15', out: '17:15' }], route: 'impostazioni',
  })
  await expect(button(page, /Orario settimanale/)).toContainText('Lun-ven: 8h 00min, pausa 45 min')
  await button(page, /Orario settimanale/).click()
  await page.getByRole('group', { name: 'Giorno' }).getByRole('button', { name: 'Giovedì' }).click()
  await page.getByLabel('Ore dovute, ore').fill('7')
  await page.getByLabel('Ore dovute, minuti').fill('12')
  await button(page, 'Salva').click()
  await expect(button(page, /Orario settimanale/)).toContainText('Varia in base al giorno')
  await goTo(page, 'Home')
  await expect(total(page)).toHaveText('+0h 15min')
  await button(page, 'Timbra entrata').click()
  await expect(page.getByTestId('hero-time')).toHaveText('15:57')
})

test("uscita anticipata fissata in Home, poi tolta", async ({ page }) => {
  await openApp(page, rome(DAY, '10:00'), {
    days: [{ date: DAY, in: '08:15' }], settings: { initialBalance: 90 },
  })
  await button(page, 'Esci prima').click()
  await button(page, 'Tieni in Home').click()
  await expect(page.getByTestId('hero-time')).toHaveText('16:30')
  await expect(button(page, 'Torna alle 17:00')).toBeVisible()
  await expect(total(page)).toHaveText('+1h 30min')
  await page.reload()
  await expect(page.getByTestId('hero-time')).toHaveText('16:30')
  await button(page, 'Calendario').click()
  await expect(page.getByRole('dialog')).toContainText('Promemoria per le 16:30')
  await button(page, 'Chiudi').click()
  await button(page, 'Torna alle 17:00').click()
  await expect(page.getByTestId('hero-time')).toHaveText('17:00')
  await button(page, 'Esci prima').click()
  await button(page, 'Tieni in Home').click()
  await jumpTo(page, rome(DAY, '16:32', 5))
  await expect(page.getByText('Puoi uscire', { exact: true })).toBeVisible()
  await button(page, 'Timbra uscita').click()
  await expect(total(page)).toHaveText('+1h 02min')
})

test('periodo di ferie: salta festivi e fine settimana, si annulla in blocco', async ({ page }) => {
  await openApp(page, rome('2026-12-31', '10:00'), { route: 'storico' })
  await button(page, 'Assenza').click()
  await page.getByLabel('Dal').fill('2027-01-04')
  await page.getByLabel('Al', { exact: true }).fill('2027-01-10')
  await button(page, 'Segna come ferie').click()
  await expect(page.getByText('Ferie: 4 giorni segnati. Saltati: 1 festivo, 2 senza ore dovute')).toBeVisible()
  await button(page, 'Mese successivo').click()
  await expect(page.getByTestId('day-2027-01-04')).toContainText('In programma')
  await expect(page.getByTestId('day-2027-01-06')).toHaveCount(0)
  await button(page, 'Annulla').click()
  await expect(page.getByTestId('day-2027-01-04')).toHaveCount(0)
})

test('recupero ore: scala la banca ore solo quando arriva il giorno', async ({ page }) => {
  const recupero = { kind: 'recupero', minutes: null } as const
  await openApp(page, rome(DAY, '23:59', 30), {
    days: [{ date: '2027-01-15', absence: recupero }], settings: { initialBalance: 600 },
  })
  await expect(total(page)).toHaveText('+10h 00min')
  await jumpTo(page, rome('2027-01-15', '08:00'))
  await expect(page.getByTestId('hero-time')).toHaveText('Recupero ore')
  await expect(page.getByText('8h 00min scalate dalla banca ore')).toBeVisible()
  await expect(total(page)).toHaveText('+2h 00min')
})

test('timbrare in un giorno di ferie chiede conferma', async ({ page }) => {
  await openApp(page, rome(DAY, '08:15'), { days: [{ date: DAY, absence: { kind: 'ferie', minutes: null } }] })
  await expect(page.getByTestId('hero-time')).toHaveText('Ferie')
  await button(page, 'Timbra entrata').click()
  await expect(page.getByRole('dialog')).toContainText('Assenza di oggi: ferie')
  await page.getByRole('dialog').getByRole('button', { name: 'Timbra entrata' }).click()
  await expect(page.getByTestId('hero-time')).toHaveText('17:00')
})

test('giorno festivo: tutto il lavoro è straordinario', async ({ page }) => {
  await openApp(page, rome('2027-01-06', '09:00'))
  await expect(page.getByTestId('hero-time')).toHaveText('Epifania')
  await button(page, 'Timbra entrata').click()
  await expect(page.getByText('Straordinario di oggi')).toBeVisible()
  await jumpTo(page, rome('2027-01-06', '13:00', 5))
  await expect(page.getByTestId('hero-time')).toHaveText('+4h 00min')
  await button(page, 'Timbra uscita').click()
  await expect(total(page)).toHaveText('+4h 00min')
})

test('permesso a ore dallo storico: anticipa l’uscita di oggi', async ({ page }) => {
  await openApp(page, rome(DAY, '08:00'), { route: 'storico' })
  await button(page, 'Assenza').click()
  await button(page, 'Permesso').click()
  await button(page, 'A ore').click()
  await button(page, 'Segna come permesso').click()
  await expect(page.getByTestId(`day-${DAY}`)).toContainText('Permesso 2h 00min')
  await goTo(page, 'Home')
  await jumpTo(page, rome(DAY, '08:15'))
  await button(page, 'Timbra entrata').click()
  await expect(page.getByTestId('hero-time')).toHaveText('15:00')
})

test('dalle Statistiche: ferie nel mese successivo, elenco ed eliminazione in blocco', async ({ page }) => {
  await openApp(page, rome('2026-12-31', '16:32'), { route: 'statistiche', settings: { initialBalance: 90 } })
  await button(page, 'Mese successivo').click()
  await expect(page.getByLabel('Anno', { exact: true })).toHaveValue('2027')
  await expect(page.getByText('Ore lavorate', { exact: true })).toHaveCount(0)
  await button(page, 'Lunedì 4 gennaio').click()
  await page.getByLabel('Al', { exact: true }).fill('2027-01-08')
  await page.getByLabel('Nota (facoltativa)').fill('Montagna')
  await page.getByRole('dialog').getByRole('button', { name: 'Segna come ferie' }).click()
  const period = page.getByTestId('period')
  await expect(period).toHaveText(/4 gen - 8 gen\s*Ferie\s*4 giorni · Montagna/)
  await expect(page.getByTestId('stats-total')).toHaveText('+1h 30min')
  await expect(page.getByText('Assenze del 2027')).toBeVisible()
  await expect(button(page, 'Mercoledì 6 gennaio: Epifania')).toBeVisible()
  await period.click()
  await button(page, 'Elimina tutte e 4 le giornate').click()
  await expect(period).toHaveCount(0)
  await button(page, 'Annulla').click()
  await expect(period).toHaveCount(1)
})

test('dalle Statistiche: riposo e altro con nota', async ({ page }) => {
  await openApp(page, rome(DAY, '10:00'), { route: 'statistiche' })
  await button(page, 'Segna assenza').click()
  await button(page, 'Riposo').click()
  await page.getByLabel('Dal').fill('2027-01-23') // sabato, scelto apposta
  await button(page, 'Segna come riposo').click()
  await expect(page.getByTestId('period')).toContainText('Sab 23 gen')
  await button(page, 'Lunedì 25 gennaio').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Altro' }).click()
  await page.getByLabel('Nota (facoltativa)').fill('Corso sicurezza')
  await button(page, 'Segna come altro').click()
  await expect(page.getByTestId('period').nth(1)).toContainText('Corso sicurezza')
  await expect(page.getByTestId('stats-total')).toHaveText('0h 00min')
})

/** Frasi italiane riconoscibili: i testi fissi e i pezzi fissi di quelli composti. */
function italianPhrases(a: unknown, b: unknown): string[] {
  if (typeof a === 'string') return a === b ? [] : [a]
  if (typeof a === 'function') {
    const parts = String(a(...Array.from({ length: a.length }, () => '§'))).split('§')
    const other = String((b as (...x: string[]) => string)(...Array.from({ length: a.length }, () => '§')))
    return parts.filter((p) => !other.includes(p))
  }
  return Object.entries(a as object).flatMap(([k, v]) => italianPhrases(v, (b as Record<string, unknown>)[k]))
}

test('inglese: si sceglie nelle Impostazioni, resta, e non lascia frasi in italiano', async ({ page }) => {
  await openApp(page, rome(DAY, '14:32'), {
    days: [...SAMPLE, { date: DAY, in: '08:15', early: 30 }, { date: '2027-01-20', absence: { kind: 'riposo', minutes: null } }],
    route: 'impostazioni',
  })
  await button(page, 'English').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
  await page.reload()

  const contains = (text: string, phrase: string) =>
    new RegExp(`(^|[^\\p{L}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(text)
  // "Data" e "Note" esistono anche in inglese: ciò che compare nel dizionario inglese non è un residuo.
  const english = italianPhrases(en, italian).join('\n')
  const phrases = italianPhrases(italian, en)
    .map((p) => p.trim())
    .filter((p) => p.length > 3 && !contains(english, p))
  expect(phrases.length).toBeGreaterThan(200)
  const leftovers = async () => {
    const text = await page.evaluate(() => [
      document.body.innerText,
      ...[...document.querySelectorAll('[aria-label],[placeholder]')].map(
        (e) => `${e.getAttribute('aria-label')} ${e.getAttribute('placeholder')}`,
      ),
    ].join('\n'))
    return phrases.filter((p) => contains(text, p))
  }
  const close = () => button(page, 'Close').click()
  expect(await leftovers(), 'Settings').toEqual([])
  await button(page, /Weekly schedule/).click()
  expect(await leftovers(), 'Weekly schedule').toEqual([])
  await close()
  await goTo(page, 'Stats')
  expect(await leftovers(), 'Stats').toEqual([])
  await button(page, 'Add absence').click()
  expect(await leftovers(), 'Add absence').toEqual([])
  await close()
  await goTo(page, 'History')
  await page.getByTestId('day-2027-01-04').click()
  expect(await leftovers(), 'Edit day').toEqual([])
  await close()
  await page.getByRole('group', { name: 'Group by' }).getByRole('button', { name: 'Month' }).click()
  expect(await leftovers(), 'History').toEqual([])
  await goTo(page, 'Home')
  await button(page, 'Leave early').click()
  expect(await leftovers(), 'Leave early').toEqual([])
  await close()
  expect(await leftovers(), 'Home').toEqual([])
  await jumpTo(page, rome(DAY, '17:15', 5))
  await button(page, 'Clock out').click()
  await expect(button(page, 'Day completed')).toBeVisible()
  await expect(page.getByText('Clocked out at 17:15 · +15 min')).toBeVisible()
  expect(await leftovers(), 'Clocked out').toEqual([])
})

test.describe('telefono in inglese', () => {
  test.use({ locale: 'en-GB' })
  test('primo avvio: parte in inglese e si può scegliere italiano', async ({ page }, info) => {
    await page.clock.install({ time: rome(DAY, '08:00') })
    await page.goto('/')
    if (info.project.name === 'iphone') await button(page, 'Continue in the browser anyway').click()
    await expect(button(page, 'Start')).toBeVisible()
    await button(page, 'Italiano').click()
    if (info.project.name === 'iphone') await button(page, 'Continua comunque nel browser').click()
    await button(page, 'Inizia').click()
    await expect(button(page, 'Timbra entrata')).toBeVisible()
  })
})

test('Cielo: gli orari restano sotto l’arco quando si timbra', async ({ page }) => {
  await openApp(page, rome(DAY, '08:15'))
  const row = page.getByText('Ingresso', { exact: true })
  const before = (await row.boundingBox())!.y
  await button(page, 'Timbra entrata').click()
  await expect(page.getByTestId('status')).toHaveText('In servizio')
  expect(Math.abs((await row.boundingBox())!.y - before)).toBeLessThan(12)
})

test('Ticket: nei giorni senza ore da fare il cartellino mostra la settimana', async ({ page }) => {
  const week = page.getByText('Ore di questa settimana')
  const settings = { background: 'plain' }
  await openApp(page, rome('2027-01-06', '10:00'), { days: [{ date: '2027-01-04', in: '08:15', out: '17:15' }], settings })
  await expect(page.getByTestId('hero-time')).toHaveText('Epifania')
  await expect(week).toBeVisible()
  await expect(week.locator('xpath=following-sibling::p')).toHaveText('8h 15min')
  // Con un turno da fare tornano gli scomparti delle ore.
  await openApp(page, rome('2027-01-07', '08:00'), { settings })
  await expect(page.getByTestId('hero-time')).toHaveText('16:45')
  await expect(week).toBeHidden()
})

test('aspetto Ticket, poi di nuovo Cielo, e santo patrono', async ({ page }) => {
  await openApp(page, rome(DAY, '08:00'), { route: 'impostazioni' })
  const look = page.locator('html')
  await expect(look).toHaveAttribute('data-look', 'sky')
  await button(page, 'Ticket').click()
  await expect(look).toHaveAttribute('data-look', 'ticket')
  await page.reload()
  await expect(look).toHaveAttribute('data-look', 'ticket')
  await expect(button(page, 'Ticket')).toHaveAttribute('aria-pressed', 'true')
  await button(page, /Santo patrono/).click()
  await page.getByLabel('Giorno').selectOption('14')
  await page.getByLabel('Mese').selectOption('1')
  await button(page, 'Salva').click()
  await expect(button(page, /Santo patrono/)).toContainText('14 gennaio')
  await goTo(page, 'Home')
  await expect(page.getByTestId('hero-time')).toHaveText('Santo patrono')
  await goTo(page, 'Impostazioni')
  await button(page, 'Cielo').click()
  await expect(look).toHaveAttribute('data-look', 'sky')
  await goTo(page, 'Home')
  await expect(page.getByTestId('hero-time')).toHaveText('Santo patrono')
})

test('backup, cancellazione e ripristino', async ({ page }) => {
  await openApp(page, rome(DAY, '20:00'), { days: SAMPLE, route: 'impostazioni' })
  // Senza menu di condivisione il file viene scaricato.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, /Crea backup/).click()])
  expect(download.suggestedFilename()).toBe('clockbank-backup-2027-01-14.json')
  const content = await readFile(await download.path())
  const [csv] = await Promise.all([page.waitForEvent('download'), button(page, /Esporta per Excel/).click()])
  expect((await readFile(await csv.path(), 'utf8')).split('\r\n')).toHaveLength(SAMPLE.length + 2)

  await goTo(page, 'Storico')
  await page.getByTestId('day-2027-01-13').click()
  await button(page, 'Elimina').click()
  await goTo(page, 'Home')
  await expect(total(page)).toHaveText('+4h 15min')

  await goTo(page, 'Impostazioni')
  const picker = page.getByLabel('Scegli il file di backup')
  await picker.setInputFiles({ name: 'foto.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('alert')).toContainText('non è un backup')
  await button(page, 'Chiudi').click()
  await picker.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: content })
  await button(page, 'Sostituisci tutto').click()
  await goTo(page, 'Home')
  await expect(total(page)).toHaveText('+4h 20min')

  await goTo(page, 'Impostazioni')
  await button(page, "Annulla l'ultimo ripristino").click()
  await expect(page.getByRole('dialog')).toContainText('andranno perse')
  await button(page, 'Annulla il ripristino').click()
  await goTo(page, 'Home')
  await expect(total(page)).toHaveText('+4h 15min')
})

test('backup dal menu di condivisione: se lo chiudi non risulta fatto', async ({ page }) => {
  await openApp(page, rome(DAY, '20:00'), { settings: { lastBackupAt: null }, route: 'impostazioni' })
  const share = (cancelled: boolean) => page.evaluate((cancelled) => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => { if (cancelled) throw new DOMException('', 'AbortError') },
    })
  }, cancelled)
  await share(true)
  await button(page, /Crea backup/).click()
  await expect(button(page, /Nessun backup finora/)).toBeVisible()
  await share(false)
  await button(page, /Crea backup/).click()
  await expect(page.getByText('Backup creato')).toBeVisible()
  await expect(button(page, /Ultimo: giovedì 14 gennaio 2027/)).toBeVisible()
})

test('telefono nuovo: il backup riporta anche il saldo iniziale', async ({ page }, info) => {
  const at = new Date(rome(DAY, '08:00')).toISOString()
  const backup = {
    app: 'clockbank', version: 1, exportedAt: at, // formato della versione 1.0
    settings: { targetMinutes: 456, breakMinutes: 30, initialBalance: 90, theme: 'auto', exitAlert: true },
    days: [{
      date: '2027-01-13', clockIn: '2027-01-13T07:15Z', clockOut: '2027-01-13T15:21Z', breakMinutes: 30,
      targetMinutes: 456, note: '', createdAt: at, updatedAt: at, deletedAt: null,
    }],
  }
  await page.clock.install({ time: rome(DAY, '09:00') })
  await page.addInitScript(() => {
    // Sul prototipo: Safari può ricreare navigator.storage e perdere ciò che gli si aggiunge.
    StorageManager.prototype.persist = async () => {
      document.documentElement.dataset.persisted = 'true'
      return true
    }
  })
  await page.goto('/')
  if (info.project.name === 'iphone') await button(page, 'Continua comunque nel browser').click()
  await expect(page.locator('html')).not.toHaveAttribute('data-persisted')
  await page.getByLabel('Scegli il file di backup').setInputFiles({
    name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  })
  await expect(button(page, 'Unisci')).toHaveCount(0)
  await button(page, 'Ripristina').click()
  await expect(total(page)).toHaveText('+1h 30min')
  // Anche senza passare da "Inizia" si chiede al telefono di conservare i dati.
  await expect(page.locator('html')).toHaveAttribute('data-persisted', 'true')
})

test("avviso all'orario di uscita e promemoria in calendario", async ({ page }) => {
  await openApp(page, rome(DAY, '16:50'), { days: [{ date: DAY, in: '08:15' }] })
  await button(page, 'Aggiungi al calendario').click()
  await expect(page.getByRole('link', { name: 'Google Calendar' })).toHaveAttribute('href', /20270114T160000Z/)
  await button(page, 'Chiudi').click()
  await page.clock.runFor(10 * 60_000 + 1000)
  await expect(page.getByText('Ore 17:00: puoi uscire')).toBeVisible()
})

test('tema scuro ricordato alla riapertura', async ({ page }) => {
  await openApp(page, rome(DAY, '08:00'), { route: 'impostazioni' })
  await button(page, 'Scuro').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test.describe('telefono impostato su un altro fuso', () => {
  test.use({ timezoneId: 'America/New_York' })
  test('usa sempre l’ora di Roma', async ({ page }) => {
    await openApp(page, rome(DAY, '08:15'))
    await expect(page.getByLabel('Ora corrente')).toHaveText('08:15')
    await button(page, 'Timbra entrata').click()
    await expect(page.getByTestId('hero-time')).toHaveText('17:00')
  })
})

// 'plain' è il Ticket.
const LOOKS = [['Cielo', 'sky'], ['Ticket', 'plain']] as const

for (const [look, background] of LOOKS) {
  test(`Home visibile senza scorrere, anche con un avviso: ${look}`, async ({ page }, info) => {
    // 647: iPhone SE con l'app installata, tolta la barra di stato.
    if (info.project.name === 'iphone') await page.setViewportSize({ width: 375, height: 647 })
    const pending: SeedDay = { date: '2027-01-12', in: '08:15' }
    const holiday: SeedDay = { date: '2027-06-02', in: '08:00', absence: { kind: 'festivita', minutes: null } }
    const cases: [string, number, SeedDay[]][] = [
      ['prima, senza avvisi', rome(DAY, '08:00'), []],
      ['prima', rome(DAY, '08:00'), [pending]],
      ['in corso', rome(DAY, '14:00'), [pending, { date: DAY, in: '08:15' }]],
      ['uscita anticipata', rome(DAY, '14:00'), [pending, { date: DAY, in: '08:15', early: 30 }]],
      ['uscita anticipata raggiunta', rome(DAY, '16:40'), [pending, { date: DAY, in: '08:15', early: 30 }]],
      ['straordinario', rome(DAY, '17:30'), [pending, { date: DAY, in: '08:15' }]],
      ['completa', rome(DAY, '18:00'), [pending, { date: DAY, in: '08:15', out: '17:15' }]],
      ['recupero', rome(DAY, '08:00'), [pending, { date: DAY, absence: { kind: 'recupero', minutes: null } }]],
      ['festa dal nome lungo', rome('2027-06-02', '10:00'), [pending]],
      ['festa lavorata', rome('2027-06-02', '10:00'), [pending, holiday]],
    ]
    for (const [name, now, days] of cases) {
      // Le due lingue si alternano: ogni frase inglese lunga capita con un avviso in alto.
      const language = cases.findIndex((c) => c[0] === name) % 2 ? 'en' : 'it'
      await openApp(page, now, { days, settings: { language, background } })
      // Il secondo carattere è molto largo: copre le differenze tra un telefono e l'altro.
      for (const font of ['system-ui', 'DejaVu Sans, Verdana']) {
        await page.addStyleTag({ content: `body, button { font-family: ${font} !important }` })
        await expect.poll(
          () => page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight),
          { message: `${name}, ${font}`, timeout: 1500 },
        ).toBeLessThanOrEqual(0)
      }
    }
  })
}

// 320 è il telefono più stretto ancora in uso, 393 l'iPhone più diffuso.
for (const [language, width, look, background] of [320, 375, 393].flatMap((w) => LOOKS.flatMap((l) => [['it', w, ...l], ['en', w, ...l]] as const))) {
  test(`campi e testi restano nello schermo: ${width} punti, ${language}, ${look}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width, height: 740 })
    const words = language === 'it' ? italian : en
    const panels: [string, () => Promise<void>][] = [
      ['', () => button(page, words.home.leaveEarly).click()],
      ['', () => button(page, words.home.forgotEntry).click()],
      ['storico', () => button(page, words.history.absence).first().click()],
      ['storico', () => button(page, words.history.addDay).click()],
      ['storico', () => page.getByTestId('day-2027-01-05').click()],
      ['statistiche', () => button(page, words.common.markAbsence).click()],
      ['statistiche', () => page.getByTestId('period').click()],
      ['impostazioni', () => button(page, words.settings.schedule).click()],
      ['impostazioni', () => button(page, words.settings.patron).click()],
      ['impostazioni', () => button(page, words.settings.initialBalance).click()],
    ]
    const days: SeedDay[] = [
      ...SAMPLE, { date: '2027-01-20', absence: { kind: 'recupero', minutes: null }, note: 'Una nota piuttosto lunga da mostrare' },
    ]
    await openApp(page, rome(DAY, '08:00'), { days, settings: { language, background } })
    // Un carattere molto largo copre le differenze tra un telefono e l'altro.
    await page.addStyleTag({ content: 'body, button, input, select, textarea { font-family: DejaVu Sans, Verdana !important }' })
    for (const [route, open] of panels) {
      await page.evaluate((hash) => { location.hash = hash }, `#/${route}`)
      await expect(page.locator('main h1')).toHaveText(
        words.nav[({ '': 'home', storico: 'history', statistiche: 'stats', impostazioni: 'settings' } as const)[route as '']],
      )
      expect.soft(await overflowing(page), `${route || 'home'} a ${width}`).toEqual([])
      await open()
      const title = await page.getByRole('dialog').getByRole('heading').first().innerText()
      expect.soft(await forceIphoneFields(page), `campi nativi in "${title}"`).toBe(0)
      expect.soft(await overflowing(page), `"${title}" a ${width}`).toEqual([])
      await expect(button(page, words.common.close)).not.toBeFocused()
      await button(page, words.common.close).click()
    }
  })
}

for (const [scheme, look, background] of LOOKS.flatMap((l) => [['light', ...l], ['dark', ...l]] as const)) {
  test.describe(`accessibilità, tema ${scheme}, ${look}`, () => {
    test.use({ colorScheme: scheme, contextOptions: { reducedMotion: 'reduce' } })
    for (const route of ['', 'storico', 'statistiche', 'impostazioni']) {
      test(route || 'home', async ({ page }) => {
        await openApp(page, rome(DAY, '14:32'), { days: [...SAMPLE, { date: DAY, in: '08:15' }], settings: { background }, route })
        const scan = async () => {
          const { violations } = await new AxeBuilder({ page }).analyze()
          return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)
        }
        expect(await scan()).toEqual([])
        if (route === 'storico') {
          await page.getByTestId('day-2027-01-05').click()
          expect(await scan()).toEqual([])
          await button(page, 'Chiudi').click()
          await button(page, 'Assenza').click()
          expect(await scan()).toEqual([])
        }
        if (route === 'impostazioni') {
          await button(page, /Orario settimanale/).click()
          expect(await scan()).toEqual([])
        }
      })
    }
  })
}

test.describe('senza rete', () => {
  test.use({ serviceWorkers: 'allow' })
  test('si riapre e timbra anche offline', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright non gestisce i service worker offline in WebKit')
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await expect.poll(() => page.evaluate(async () => {
      const names = await caches.keys()
      const counts = await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).length))
      return counts.reduce((a, b) => a + b, 0)
    })).toBeGreaterThan(5)
    await context.setOffline(true)
    await page.reload()
    await page.locator('h1').first().waitFor()
    const skip = button(page, 'Continua comunque nel browser')
    if (await skip.isVisible()) await skip.click()
    await button(page, 'Inizia').click()
    await button(page, 'Timbra entrata').click()
    await expect(button(page, 'Timbra uscita')).toBeVisible()
    await page.reload()
    await expect(button(page, 'Timbra uscita')).toBeVisible()
  })

  /** Lo stesso service worker con un altro indirizzo: per il browser è una versione nuova. */
  const publish = (page: Page) => page.evaluate(async () => {
    await navigator.serviceWorker.ready
    await navigator.serviceWorker.register('./sw.js?nuova', { scope: './' })
  })
  const notice = (page: Page) => button(page, 'Nuova versione: aggiorna')

  test('aggiornamento: il controllo a mano, la striscia in Home e l’installazione', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright non gestisce i service worker offline in WebKit')
    await openApp(page, rome(DAY, '08:00'), { route: 'impostazioni' })
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
    await button(page, /Controlla aggiornamenti/).click()
    await expect(page.getByText("Hai già l'ultima versione")).toBeVisible()

    await publish(page)
    await page.clock.runFor(1000)
    await expect(button(page, 'Installa la nuova versione')).toBeVisible()
    await goTo(page, 'Home')
    await button(page, 'Timbra entrata').click()
    await page.clock.runFor(11_000)
    await Promise.all([page.waitForEvent('load'), notice(page).click()])
    await expect(button(page, 'Timbra uscita')).toBeVisible()
  })
})
