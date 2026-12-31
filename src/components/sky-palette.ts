import type { SkyPhase } from '../domain/sun'

export interface SkyTone {
  /** Sfumatura dall'alto verso il basso. */
  top: string
  middle: string
  bottom: string
  /** Testo principale e secondario: leggibili su tutta la sfumatura (vedi sky-palette.test.ts). */
  ink: string
  soft: string
  /** Velo leggero dietro ai titoli delle altre sezioni. */
  tint: string
}

export const SKY: Record<'light' | 'dark', Record<SkyPhase, SkyTone>> = {
  light: {
    dawn: { top: '#c3c4f6', middle: '#f3cfdc', bottom: '#fde4c3', ink: '#1d1838', soft: '#463d63', tint: '#e9d9f0' },
    day: { top: '#a4d2fb', middle: '#c9e4fc', bottom: '#e9f4fe', ink: '#10213c', soft: '#334863', tint: '#cfe6fc' },
    sunset: { top: '#b9aaf0', middle: '#f6b9ae', bottom: '#fed9a3', ink: '#28132f', soft: '#4d2f51', tint: '#f3cfd0' },
    night: { top: '#12132f', middle: '#1f2050', bottom: '#2f2f6e', ink: '#ffffff', soft: '#c9caee', tint: '#d5d5ef' },
  },
  dark: {
    dawn: { top: '#262350', middle: '#43315f', bottom: '#5f3d59', ink: '#ffffff', soft: '#dccfe4', tint: '#2b2442' },
    day: { top: '#12305a', middle: '#1a3f70', bottom: '#234e86', ink: '#ffffff', soft: '#c9daf1', tint: '#152a47' },
    sunset: { top: '#2b2053', middle: '#573056', bottom: '#7b3f4d', ink: '#ffffff', soft: '#ead5dc', tint: '#38233f' },
    night: { top: '#0a0b1c', middle: '#13143a', bottom: '#1d1e4c', ink: '#ffffff', soft: '#c3c4e6', tint: '#17183a' },
  },
}
