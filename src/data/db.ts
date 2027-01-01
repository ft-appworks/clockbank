import Dexie, { type EntityTable } from 'dexie'
import type { MonthDay } from '../domain/holidays'
import { defaultSchedule, type WeekSchedule } from '../domain/schedule'
import type { WorkDay } from '../domain/workday'
import type { Language } from '../i18n'
import { upgradeDay, upgradeSettings, type SettingsV1, type WorkDayV1 } from './migrate'

export type Theme = 'auto' | 'light' | 'dark'
/** 'plain' è l'aspetto Ticket: il nome resta quello che si trova nei backup già salvati. */
export type Background = 'sky' | 'plain'

export interface Settings {
  id: 'main'
  schedule: WeekSchedule
  /** Festa del patrono, "06-29". */
  patronSaint: MonthDay | null
  initialBalance: number
  language: Language
  theme: Theme
  background: Background
  exitAlert: boolean
  lastBackupAt: string | null
  onboarded: boolean
  /** Ultimo promemoria messo in calendario, per segnalare se l'orario cambia. */
  calendarReminder: { date: string; exit: string } | null
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  schedule: defaultSchedule(480, 45),
  patronSaint: null,
  initialBalance: 0,
  language: 'it',
  theme: 'auto',
  background: 'sky',
  exitAlert: true,
  lastBackupAt: null,
  onboarded: false,
  calendarReminder: null,
}

export interface Snapshot {
  id: 'before-restore'
  takenAt: string
  settings: Settings
  days: WorkDay[]
}

export class ClockBankDb extends Dexie {
  days!: EntityTable<WorkDay, 'date'>
  settings!: EntityTable<Settings, 'id'>
  snapshots!: EntityTable<Snapshot, 'id'>

  constructor(name = 'clockbank-db') {
    super(name)
    this.version(1).stores({ days: 'date', settings: 'id', snapshots: 'id' })
    this.version(2).upgrade(async (tx) => {
      await tx.table('days').toCollection().modify((day: WorkDayV1, ref) => {
        ref.value = upgradeDay(day)
      })
      await tx.table('settings').toCollection().modify((settings: SettingsV1, ref) => {
        ref.value = upgradeSettings(settings)
      })
      await tx.table('snapshots').toCollection().modify(
        (snapshot: { settings: SettingsV1; days: WorkDayV1[] }, ref) => {
          ref.value = {
            ...snapshot,
            settings: upgradeSettings(snapshot.settings),
            days: snapshot.days.map(upgradeDay),
          }
        },
      )
    })
  }
}

export const db = new ClockBankDb()
