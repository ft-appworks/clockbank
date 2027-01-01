import type { SkyPhase } from '../domain/sun'

export interface SkyTone {
  /** Sfumatura dall'alto verso il basso. */
  top: string
  middle: string
  bottom: string
  /** Testo principale e secondario: leggibili su tutta la sfumatura (vedi sky-palette.test.ts). */
  ink: string
  soft: string
  /** Testo sopra un pulsante del colore di `ink`. */
  inverse: string
  /** Sfondo dei riquadri, che lascia intravedere il cielo. */
  glass: string
  /** Solo nel Ticket: la luce che entra dalla finestra. */
  light?: string
}

const DAYLIGHT = 'rgb(255 255 255 / 0.8)'
const DUSK = 'rgb(13 22 48 / 0.5)'

export const SKY: Record<'light' | 'dark', Record<SkyPhase, SkyTone>> = {
  light: {
    dawn: { top: '#bcc3f5', middle: '#f0d3e2', bottom: '#fde4c3', ink: '#1d1838', soft: '#463d63', inverse: '#ffffff', glass: DAYLIGHT },
    day: { top: '#9ccdf8', middle: '#d4e9fc', bottom: '#fdf0de', ink: '#10233f', soft: '#344964', inverse: '#ffffff', glass: DAYLIGHT },
    sunset: { top: '#b3b0f2', middle: '#f6bfb0', bottom: '#fedba6', ink: '#28132f', soft: '#4d2f51', inverse: '#ffffff', glass: DAYLIGHT },
    // Crepuscolo: abbastanza scuro da sembrare notte, ma lontano dal quasi nero del tema scuro.
    night: { top: '#2c3675', middle: '#434f98', bottom: '#5f66a3', ink: '#ffffff', soft: '#eceeff', inverse: '#2c3675', glass: 'rgb(255 255 255 / 0.92)' },
  },
  dark: {
    dawn: { top: '#363c78', middle: '#634c85', bottom: '#845a6a', ink: '#f3f7ff', soft: '#ece6f3', inverse: '#363c78', glass: DUSK },
    day: { top: '#14487f', middle: '#225e96', bottom: '#4b6486', ink: '#f3f7ff', soft: '#d6e4f6', inverse: '#14487f', glass: DUSK },
    sunset: { top: '#3d2f70', middle: '#7a4468', bottom: '#935340', ink: '#f3f7ff', soft: '#f6e8e6', inverse: '#3d2f70', glass: DUSK },
    night: { top: '#070a1c', middle: '#111a3e', bottom: '#2b2c5c', ink: '#f3f7ff', soft: '#bcc6e2', inverse: '#070a1c', glass: 'rgb(17 25 56 / 0.95)' },
  },
}

const LABEL = 'rgb(255 254 251 / 0.94)'
const SLATE = 'rgb(27 38 33 / 0.94)'
const LIGHT_TEXT = { ink: '#0c1c16', soft: '#4c5c55', inverse: '#fbfffc', glass: LABEL }
const DARK_TEXT = { ink: '#e7efea', soft: '#aab8b1', inverse: '#0e1714', glass: SLATE }

/** Il Ticket: una carta che cambia di poco con la luce del momento. */
export const PAPER: Record<'light' | 'dark', Record<SkyPhase, SkyTone>> = {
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
