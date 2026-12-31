import Dexie, { type EntityTable } from 'dexie'
import type { WorkDay } from '../domain/workday'

export type Theme = 'auto' | 'light' | 'dark'

export interface Settings {
  id: 'main'
  targetMinutes: number
  breakMinutes: number
  initialBalance: number
  theme: Theme
  exitAlert: boolean
  lastBackupAt: string | null
  onboarded: boolean
  /** Ultimo promemoria messo in calendario, per segnalare se l'orario cambia. */
  calendarReminder: { date: string; exit: string } | null
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  targetMinutes: 480,
  breakMinutes: 45,
  initialBalance: 0,
  theme: 'auto',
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

export class TimbratureDb extends Dexie {
  days!: EntityTable<WorkDay, 'date'>
  settings!: EntityTable<Settings, 'id'>
  snapshots!: EntityTable<Snapshot, 'id'>

  constructor(name = 'timbrature-db') {
    super(name)
    this.version(1).stores({ days: 'date', settings: 'id', snapshots: 'id' })
  }
}

export const db = new TimbratureDb()
