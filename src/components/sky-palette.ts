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
}

const DAYLIGHT = 'rgb(255 255 255 / 0.8)'
const DUSK = 'rgb(13 22 48 / 0.6)'

export const SKY: Record<'light' | 'dark', Record<SkyPhase, SkyTone>> = {
  light: {
    dawn: { top: '#bcc3f5', middle: '#f0d3e2', bottom: '#fde4c3', ink: '#1d1838', soft: '#463d63', inverse: '#ffffff', glass: DAYLIGHT },
    day: { top: '#9ccdf8', middle: '#d4e9fc', bottom: '#fdf0de', ink: '#10233f', soft: '#344964', inverse: '#ffffff', glass: DAYLIGHT },
    sunset: { top: '#b3b0f2', middle: '#f6bfb0', bottom: '#fedba6', ink: '#28132f', soft: '#4d2f51', inverse: '#ffffff', glass: DAYLIGHT },
    night: { top: '#9aa8e8', middle: '#bdc5f2', bottom: '#dfd9f5', ink: '#171a40', soft: '#343869', inverse: '#ffffff', glass: DAYLIGHT },
  },
  dark: {
    dawn: { top: '#14152f', middle: '#372f5e', bottom: '#6b4767', ink: '#f3f7ff', soft: '#d6d0e8', inverse: '#14152f', glass: DUSK },
    day: { top: '#14487f', middle: '#225e96', bottom: '#4b6486', ink: '#f3f7ff', soft: '#d6e4f6', inverse: '#14487f', glass: 'rgb(13 22 48 / 0.5)' },
    sunset: { top: '#17143a', middle: '#4a2b57', bottom: '#7a4256', ink: '#f3f7ff', soft: '#e2d3e0', inverse: '#17143a', glass: DUSK },
    night: { top: '#070a1c', middle: '#111a3e', bottom: '#2b2c5c', ink: '#f3f7ff', soft: '#bcc6e2', inverse: '#070a1c', glass: DUSK },
  },
}
