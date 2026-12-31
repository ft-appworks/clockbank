import type { SkyPhase } from '../domain/sun'

export interface SkyTone {
  /** Sfumatura dall'alto verso il basso. */
  top: string
  middle: string
  bottom: string
  /** Testo principale e secondario: leggibili su tutta la sfumatura (vedi sky-palette.test.ts). */
  ink: string
  soft: string
}

export const SKY: Record<'light' | 'dark', Record<SkyPhase, SkyTone>> = {
  light: {
    dawn: { top: '#c3c4f6', middle: '#f3cfdc', bottom: '#fde4c3', ink: '#1d1838', soft: '#463d63' },
    day: { top: '#a4d2fb', middle: '#c9e4fc', bottom: '#e9f4fe', ink: '#10213c', soft: '#334863' },
    sunset: { top: '#b9aaf0', middle: '#f6b9ae', bottom: '#fed9a3', ink: '#28132f', soft: '#4d2f51' },
    night: { top: '#12132f', middle: '#1f2050', bottom: '#2f2f6e', ink: '#ffffff', soft: '#c9caee' },
  },
  dark: {
    dawn: { top: '#262350', middle: '#43315f', bottom: '#5f3d59', ink: '#ffffff', soft: '#dccfe4' },
    day: { top: '#12305a', middle: '#1a3f70', bottom: '#234e86', ink: '#ffffff', soft: '#c9daf1' },
    sunset: { top: '#2b2053', middle: '#573056', bottom: '#7b3f4d', ink: '#ffffff', soft: '#ead5dc' },
    night: { top: '#0a0b1c', middle: '#13143a', bottom: '#1d1e4c', ink: '#ffffff', soft: '#c3c4e6' },
  },
}
