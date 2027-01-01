import { z } from 'zod'
import { dateKeyOf, instantDate, instantMs, isDateKey } from '../domain/time'
import { excludesTimes, LIMITS } from '../domain/validation'
import { ABSENCE_KINDS, type WorkDay } from '../domain/workday'
import { t } from '../i18n'
import { db, type Settings } from './db'
import { upgradeDay, upgradeSettings } from './migrate'
import { getSettings, updateSettings } from './settings-repo'

// Niente codice generato al volo: lo vieta la Content Security Policy dell'app.
z.config({ jitless: true })

export const BACKUP_VERSION = 3

const instant = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/)
  .refine((v) => !Number.isNaN(instantMs(v)))
const timestamp = z.string().refine((v) => !Number.isNaN(Date.parse(v)))

const minutes = (max: number) => z.number().int().min(0).max(max)

const dayFields = z.object({
  date: z.string().refine(isDateKey),
  clockIn: instant.nullable(),
  clockOut: instant.nullable(),
  breakMinutes: minutes(LIMITS.break),
  targetMinutes: minutes(LIMITS.target),
  note: z.string().max(2000),
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: timestamp.nullable(),
})

const coherentTimes = (d: z.infer<typeof dayFields>) =>
  (!d.clockIn || !d.clockOut || d.clockOut > d.clockIn) &&
  (!d.clockIn || instantDate(d.clockIn) === d.date)
const hasTimes = (d: { clockIn: string | null; clockOut: string | null }) =>
  d.clockIn !== null || d.clockOut !== null
const uniqueDates = (days: { date: string }[]) =>
  new Set(days.map((d) => d.date)).size === days.length

const dayV1 = dayFields.refine((d) => coherentTimes(d) && hasTimes(d))
const dayV2 = dayFields
  .extend({
    absence: z
      .object({
        kind: z.enum(ABSENCE_KINDS),
        minutes: z.number().int().min(1).max(LIMITS.target).nullable(),
      })
      .nullable(),
    plannedEarlyMinutes: minutes(LIMITS.target).nullable(),
  })
  .refine((d) =>
    coherentTimes(d) && (hasTimes(d) ? !excludesTimes(d.absence) : d.absence !== null))

const commonSettings = z.object({
  initialBalance: z.number().int(),
  theme: z.enum(['auto', 'light', 'dark']),
  exitAlert: z.boolean(),
})

const envelope = { app: z.literal('clockbank'), exportedAt: timestamp }

const backupV1 = z.object({
  ...envelope,
  version: z.literal(1),
  settings: commonSettings.extend({
    targetMinutes: minutes(LIMITS.target),
    breakMinutes: minutes(LIMITS.break),
  }),
  days: z.array(dayV1).refine(uniqueDates),
})

/** La 3 aggiunge lingua, riposo e altro: ogni file della 2 è valido anche qui. */
const backupV3 = z.object({
  ...envelope,
  version: z.union([z.literal(2), z.literal(3)]),
  settings: commonSettings.extend({
    schedule: z
      .array(z.object({ targetMinutes: minutes(LIMITS.target), breakMinutes: minutes(LIMITS.break) }))
      .length(7),
    patronSaint: z.string().refine((v) => isDateKey(`2028-${v}`)).nullable(),
    background: z.enum(['sky', 'plain']),
    language: z.enum(['it', 'en']).optional(),
  }),
  days: z.array(dayV2).refine(uniqueDates),
})

export type Backup = z.infer<typeof backupV3>
export type RestoreMode = 'replace' | 'merge'

export class BackupError extends Error {}

export async function createBackup(nowMs = Date.now(), store = db): Promise<Backup> {
  const { schedule, patronSaint, background, language, initialBalance, theme, exitAlert } =
    await getSettings(store)
  return {
    app: 'clockbank',
    version: BACKUP_VERSION,
    exportedAt: new Date(nowMs).toISOString(),
    settings: { schedule, patronSaint, background, language, initialBalance, theme, exitAlert },
    days: await store.days.toArray(),
  }
}

export function backupFileName(nowMs = Date.now()): string {
  return `clockbank-backup-${dateKeyOf(nowMs)}.json`
}

/** Valida tutto il file prima di toccare i dati. Converte i backup della versione 1.0. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError(t.errors.backupUnreadable)
  }
  const version = (raw as { version?: unknown } | null)?.version
  if (typeof version === 'number' && version > BACKUP_VERSION) {
    throw new BackupError(t.errors.backupNewer)
  }
  if (version === 1) {
    const old = backupV1.safeParse(raw)
    if (old.success) {
      return {
        ...old.data,
        version: BACKUP_VERSION,
        settings: upgradeSettings(old.data.settings),
        days: old.data.days.map(upgradeDay),
      }
    }
  }
  const parsed = backupV3.safeParse(raw)
  if (!parsed.success) {
    throw new BackupError(t.errors.backupInvalid)
  }
  return parsed.data
}

export interface RestorePreview {
  /** Giornate visibili contenute nel backup. */
  inBackup: number
  /** Giornate visibili ora sul telefono. */
  onDevice: number
  /** Giornate che l'unione aggiungerebbe, aggiornerebbe o eliminerebbe. */
  mergeChanges: number
}

const isNewer = (candidate: WorkDay, current: WorkDay | undefined) =>
  !current || Date.parse(candidate.updatedAt) > Date.parse(current.updatedAt)

export async function previewRestore(backup: Backup, store = db): Promise<RestorePreview> {
  const current = new Map((await store.days.toArray()).map((d) => [d.date, d]))
  return {
    inBackup: backup.days.filter((d) => !d.deletedAt).length,
    onDevice: [...current.values()].filter((d) => !d.deletedAt).length,
    mergeChanges: backup.days.filter(
      (d) => isNewer(d, current.get(d.date)) && !(d.deletedAt && !current.has(d.date)),
    ).length,
  }
}

/**
 * "replace" riporta l'app esattamente al backup. "merge" tiene, per ogni data, la
 * versione modificata più di recente e lascia invariate le impostazioni.
 * In entrambi i casi lo stato precedente resta recuperabile con undoRestore.
 */
export async function restoreBackup(
  backup: Backup,
  mode: RestoreMode,
  nowMs = Date.now(),
  store = db,
): Promise<void> {
  await store.transaction('rw', store.days, store.settings, store.snapshots, async () => {
    const settings = await getSettings(store)
    const days = await store.days.toArray()
    await store.snapshots.put({
      id: 'before-restore', takenAt: new Date(nowMs).toISOString(), settings, days,
    })
    if (mode === 'replace') {
      await store.days.clear()
      await store.days.bulkPut(backup.days)
      await updateSettings(
        {
          ...backup.settings,
          // I backup precedenti alle lingue non la indicano: resta quella in uso.
          language: backup.settings.language ?? settings.language,
          lastBackupAt: backup.exportedAt,
          onboarded: true,
          calendarReminder: null,
        },
        store,
      )
    } else {
      const current = new Map(days.map((d) => [d.date, d]))
      await store.days.bulkPut(backup.days.filter((d) => isNewer(d, current.get(d.date))))
      await updateSettings({ onboarded: true }, store)
    }
  })
}

export async function undoRestore(store = db): Promise<boolean> {
  return store.transaction('rw', store.days, store.settings, store.snapshots, async () => {
    const snapshot = await store.snapshots.get('before-restore')
    if (!snapshot) return false
    await store.days.clear()
    await store.days.bulkPut(snapshot.days)
    await store.settings.put(snapshot.settings as Settings)
    await store.snapshots.delete('before-restore')
    return true
  })
}

const BACKUP_MAX_AGE_MS = 14 * 86_400_000
const DAYS_BEFORE_FIRST_REMINDER = 5

/** Ricorda il backup solo se ci sono dati nuovi e quello precedente è vecchio o manca. */
export function isBackupDue(days: WorkDay[], lastBackupAt: string | null, nowMs: number): boolean {
  if (!lastBackupAt) return days.length >= DAYS_BEFORE_FIRST_REMINDER
  const last = Date.parse(lastBackupAt)
  return nowMs - last > BACKUP_MAX_AGE_MS && days.some((d) => Date.parse(d.updatedAt) > last)
}
