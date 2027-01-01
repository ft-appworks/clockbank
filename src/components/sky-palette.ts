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
    // Di notte il cielo è scuro anche con il tema chiaro: i riquadri restano quasi bianchi.
    night: { top: '#12132f', middle: '#23265c', bottom: '#46447f', ink: '#ffffff', soft: '#d0d3f2', inverse: '#12132f', glass: 'rgb(255 255 255 / 0.97)' },
  },
  dark: {
    dawn: { top: '#14152f', middle: '#372f5e', bottom: '#6b4767', ink: '#f3f7ff', soft: '#d6d0e8', inverse: '#14152f', glass: DUSK },
    day: { top: '#0a1530', middle: '#1c3767', bottom: '#4c4a7c', ink: '#f3f7ff', soft: '#bfcee6', inverse: '#0a1530', glass: DUSK },
    sunset: { top: '#17143a', middle: '#4a2b57', bottom: '#7a4256', ink: '#f3f7ff', soft: '#e2d3e0', inverse: '#17143a', glass: DUSK },
    night: { top: '#070a1c', middle: '#111a3e', bottom: '#2b2c5c', ink: '#f3f7ff', soft: '#bcc6e2', inverse: '#070a1c', glass: DUSK },
  },
}
