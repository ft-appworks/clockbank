import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PAPER, SKY } from './sky-palette'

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

/** Valore di un colore nei fogli di stile: come nel browser, vale l'ultima definizione adatta al tema e all'aspetto. */
const css = readFileSync('src/index.css', 'utf8') + readFileSync('src/ticket.css', 'utf8')
const token = (look: Look, theme: 'light' | 'dark', name: string) => {
  const roots = look === 'ticket' ? [':root', ":root[data-look='ticket']"] : [':root']
  const blocks = roots.flatMap((root) => (theme === 'dark' ? [`${root} {`, `${root}[data-theme='dark'] {`] : [`${root} {`]))
  const values = blocks.map((b) => css.slice(css.indexOf(b), css.indexOf('}', css.indexOf(b))).match(new RegExp(`${name}: (#\\w{6}|rgb[^;]+)`))?.[1])
  return values.findLast(Boolean)!
}

const LOOKS = { sky: SKY, ticket: PAPER }
type Look = keyof typeof LOOKS

describe.each(['sky', 'ticket'] as const)('leggibilità, aspetto %s', (look) => {
  const cases = (['light', 'dark'] as const).flatMap((theme) =>
    (['dawn', 'day', 'sunset', 'night'] as const).map((phase) => [theme, phase] as const),
  )
  it.each(cases)('tema %s, %s: pulsanti leggibili', (theme, phase) => {
    const { ink, inverse } = LOOKS[look][theme][phase]
    expect(contrast(channels(ink), channels(inverse))).toBeGreaterThanOrEqual(4.5)
  })
  it.each(cases)('tema %s, %s: contrasto almeno 4,5 su tutta la sfumatura', (theme, phase) => {
    const { top, middle, bottom, ink, soft, glass } = LOOKS[look][theme][phase]
    for (const [from, to] of [[top, middle], [middle, bottom]] as const) {
      for (let t = 0; t <= 1; t += 0.1) {
        const background = mix(from, to, t)
        expect(contrast(channels(ink), background)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(channels(soft), background)).toBeGreaterThanOrEqual(4.5)
        // Dentro i riquadri: testi e colori di stato sopra il vetro.
        const surface = paint(glass, background)
        for (const name of ['--c-ink', '--c-muted', '--c-primary', '--pos', '--neg', '--warn', '--absence']) {
          expect(contrast(channels(token(look, theme, name)), surface), `${name} su ${surface.map(Math.round)}`).toBeGreaterThanOrEqual(4.5)
        }
        // Le caselle del calendario: testo colorato sulla propria tinta.
        for (const [name, tint] of [['--pos', '--pos-soft'], ['--neg', '--neg-soft'], ['--warn', '--warn-soft'], ['--absence', '--absence-soft'], ['--c-muted', '--field']] as const) {
          const cell = paint(token(look, theme, tint), surface)
          expect(contrast(channels(token(look, theme, name)), cell), `${name} su ${cell.map(Math.round)}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})
