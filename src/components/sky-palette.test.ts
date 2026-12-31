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

describe('leggibilità del cielo', () => {
  const cases = (['light', 'dark'] as const).flatMap((theme) =>
    (['dawn', 'day', 'sunset', 'night'] as const).map((phase) => [theme, phase] as const),
  )
  it.each(cases)('tema %s, %s: contrasto almeno 4,5 su tutta la sfumatura', (theme, phase) => {
    const { top, middle, bottom, ink, soft } = SKY[theme][phase]
    for (const [from, to] of [[top, middle], [middle, bottom]] as const) {
      for (let t = 0; t <= 1; t += 0.1) {
        const background = mix(from, to, t)
        expect(contrast(channels(ink), background)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(channels(soft), background)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
  it.each(cases)('tema %s, %s: i titoli delle altre sezioni restano leggibili', (theme, phase) => {
    const [ink, muted] = theme === 'light' ? ['#16161f', '#5a5a68'] : ['#f0f0f6', '#a2a2b3']
    const { tint } = SKY[theme][phase]
    expect(contrast(channels(ink), channels(tint))).toBeGreaterThanOrEqual(7)
    expect(contrast(channels(muted), channels(tint))).toBeGreaterThanOrEqual(4.5)
  })
})
