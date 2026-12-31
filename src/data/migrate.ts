import { defaultSchedule } from '../domain/schedule'
import type { WorkDay } from '../domain/workday'
import type { Settings } from './db'

/** Formato della versione 1.0: un solo orario per tutti i giorni e nessuna assenza. */
export type WorkDayV1 = Omit<WorkDay, 'absence' | 'plannedEarlyMinutes'>
export type SettingsV1 = Omit<Settings, 'schedule' | 'patronSaint' | 'background' | 'language'> & {
  targetMinutes: number
  breakMinutes: number
}

/** I valori registrati non cambiano, quindi nemmeno i saldi. */
export function upgradeDay(day: WorkDayV1): WorkDay {
  return { ...day, absence: null, plannedEarlyMinutes: null }
}

export function upgradeSettings<T extends { targetMinutes: number; breakMinutes: number }>(
  { targetMinutes, breakMinutes, ...rest }: T,
) {
  return {
    ...rest,
    schedule: defaultSchedule(targetMinutes, breakMinutes),
    patronSaint: null,
    background: 'sky' as const,
  }
}
