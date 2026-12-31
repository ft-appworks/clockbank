import { holidayName, type MonthDay } from './holidays'
import { weekdayIndex, type DateKey } from './time'
import type { WorkDay } from './workday'

export interface DaySchedule {
  targetMinutes: number
  breakMinutes: number
}

/** Sette giorni, da lunedì a domenica. */
export type WeekSchedule = DaySchedule[]

export const WEEKDAYS = [
  'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica',
] as const

/** Dal lunedì al venerdì gli stessi valori; nel fine settimana nessuna ora dovuta. */
export function defaultSchedule(targetMinutes: number, breakMinutes: number): WeekSchedule {
  return WEEKDAYS.map((_, i) =>
    i < 5 ? { targetMinutes, breakMinutes } : { targetMinutes: 0, breakMinutes: 0 },
  )
}

/** Valori con cui nasce una giornata: orario di quel giorno della settimana e festività. */
export function dayDefaults(
  date: DateKey,
  settings: { schedule: WeekSchedule; patronSaint: MonthDay | null },
): Pick<WorkDay, 'targetMinutes' | 'breakMinutes' | 'absence'> {
  const { targetMinutes, breakMinutes } = settings.schedule[weekdayIndex(date)]!
  return holidayName(date, settings.patronSaint)
    ? { targetMinutes, breakMinutes: 0, absence: { kind: 'festivita', minutes: null } }
    : { targetMinutes, breakMinutes, absence: null }
}
