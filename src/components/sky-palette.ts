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
    night: { top: '#070a1c', middle: '#111a3e', bottom: '#2b2c5c', ink: '#f3f7ff', soft: '#bcc6e2', inverse: '#070a1c', glass: 'rgb(13 22 48 / 0.6)' },
  },
}
