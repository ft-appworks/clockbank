import type { SkyPhase } from '../domain/sun'

export interface SkyTone {
  /** La carta, dall'alto verso il basso: cambia di poco con la luce del momento. */
  top: string
  middle: string
  bottom: string
  /** Testo principale e secondario: leggibili su tutta la pagina (vedi sky-palette.test.ts). */
  ink: string
  soft: string
  /** Testo sopra un pulsante del colore di `ink`. */
  inverse: string
  /** Fondo delle etichette appoggiate sulla carta. */
  glass: string
  /** La luce che entra dalla finestra. */
  light: string
}

const LABEL = 'rgb(255 254 251 / 0.94)'
const SLATE = 'rgb(27 38 33 / 0.94)'
const LIGHT_TEXT = { ink: '#0c1c16', soft: '#4c5c55', inverse: '#fbfffc', glass: LABEL }
const DARK_TEXT = { ink: '#e7efea', soft: '#aab8b1', inverse: '#0e1714', glass: SLATE }

export const SKY: Record<'light' | 'dark', Record<SkyPhase, SkyTone>> = {
  light: {
    dawn: { top: '#f8f0e4', middle: '#f9f2e8', bottom: '#f4ecdf', light: '#fffaf0', ...LIGHT_TEXT },
    day: { top: '#f7f4eb', middle: '#f9f6ee', bottom: '#f3f0e5', light: '#fffef8', ...LIGHT_TEXT },
    sunset: { top: '#f6ecdf', middle: '#f6e8d9', bottom: '#f1e0cd', light: '#ffe6c4', ...LIGHT_TEXT },
    night: { top: '#e9e8e2', middle: '#e7e6e1', bottom: '#e1e1dc', light: '#f4f6f5', ...LIGHT_TEXT },
  },
  dark: {
    dawn: { top: '#17211d', middle: '#1a2420', bottom: '#1d2521', light: 'rgb(240 214 176 / 0.1)', ...DARK_TEXT },
    day: { top: '#16211c', middle: '#1a2721', bottom: '#1b2823', light: 'rgb(214 245 230 / 0.1)', ...DARK_TEXT },
    sunset: { top: '#1b201b', middle: '#20231d', bottom: '#25231c', light: 'rgb(246 190 130 / 0.12)', ...DARK_TEXT },
    night: { top: '#0c1411', middle: '#0e1714', bottom: '#101916', light: 'rgb(196 214 222 / 0.05)', ...DARK_TEXT },
  },
}
