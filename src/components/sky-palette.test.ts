import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SKY } from './sky-palette'

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}
const mix = (a: string, b: string, t: number) =>
  channels(a).map((c, i) => c * (1 - t) + channels(b)[i]! * t)

/** Un colore, anche trasparente, steso sopra un altro. */
const paint = (color: string, under: number[]) => {
  if (color.startsWith('#')) return channels(color)
  const [r, g, b, alpha] = color.match(/[\d.]+/g)!.map(Number) as [number, number, number, number]
  return [r, g, b].map((c, i) => c * alpha + under[i]! * (1 - alpha))
}

/** Valore di un colore in index.css: con il cielo vale l'ultima definizione adatta al tema. */
const css = readFileSync('src/index.css', 'utf8')
const token = (theme: 'light' | 'dark', name: string) => {
  const blocks = [':root {', ...(theme === 'dark' ? [":root[data-theme='dark'] {"] : []), ':root[data-sky] {', ...(theme === 'dark' ? [":root[data-sky][data-theme='dark'] {"] : [])]
  // Un colore del tema scuro vince su quello del cielo, che è scritto per il tema chiaro.
  const values = blocks.map((b) => css.slice(css.indexOf(b), css.indexOf('}', css.indexOf(b))).match(new RegExp(`${name}: (#\\w{6}|rgb[^;]+)`))?.[1])
  return values.findLast(Boolean)!
}

describe('leggibilità del cielo', () => {
  const cases = (['light', 'dark'] as const).flatMap((theme) =>
    (['dawn', 'day', 'sunset', 'night'] as const).map((phase) => [theme, phase] as const),
  )
  it.each(cases)('tema %s, %s: pulsanti leggibili', (theme, phase) => {
    const { ink, inverse } = SKY[theme][phase]
    expect(contrast(channels(ink), channels(inverse))).toBeGreaterThanOrEqual(4.5)
  })
  it.each(cases)('tema %s, %s: contrasto almeno 4,5 su tutta la sfumatura', (theme, phase) => {
    const { top, middle, bottom, ink, soft, glass } = SKY[theme][phase]
    for (const [from, to] of [[top, middle], [middle, bottom]] as const) {
      for (let t = 0; t <= 1; t += 0.1) {
        const background = mix(from, to, t)
        expect(contrast(channels(ink), background)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(channels(soft), background)).toBeGreaterThanOrEqual(4.5)
        // Dentro i riquadri: testi e colori di stato sopra il vetro.
        const surface = paint(glass, background)
        for (const name of ['--c-ink', '--c-muted', '--c-primary', '--pos', '--neg', '--warn', '--absence']) {
          expect(contrast(channels(token(theme, name)), surface), `${name} su ${surface.map(Math.round)}`).toBeGreaterThanOrEqual(4.5)
        }
        // Le caselle del calendario: testo colorato sulla propria tinta.
        for (const [name, tint] of [['--pos', '--pos-soft'], ['--neg', '--neg-soft'], ['--warn', '--warn-soft'], ['--absence', '--absence-soft'], ['--c-muted', '--field']] as const) {
          const cell = paint(token(theme, tint), surface)
          expect(contrast(channels(token(theme, name)), cell), `${name} su ${cell.map(Math.round)}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})
