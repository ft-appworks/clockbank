import {
  BellRing, CalendarDays, ChevronRight, FileSpreadsheet, HardDriveDownload, HardDriveUpload,
  PartyPopper, PiggyBank, RefreshCw, Share, SmartphoneNfc, Undo2, type LucideIcon,
} from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ReactNode } from 'react'
import { PageHeader } from '../../components/Sky'
import { useToast } from '../../components/Toast'
import { useUpdate } from '../../components/UpdatePrompt'
import { Balance, Button, Card, Chip, ConfirmSheet, DurationInput, Section, Segmented, Sheet } from '../../components/ui'
import { backupFileName, createBackup, undoRestore } from '../../data/backup'
import { toCsv } from '../../data/csv'
import { db, type Background, type Theme } from '../../data/db'
import { deliverFile } from '../../data/files'
import { updateSettings } from '../../data/settings-repo'
import { dateKeyOf, formatFullDay, formatMonthDay, inSentence, timeOf } from '../../domain/time'
import { useData } from '../../hooks/useData'
import { isIos, isStandalone, useInstall } from '../../hooks/useInstall'
import { LANGUAGES, t, type Language } from '../../i18n'
import { PatronSheet } from './PatronSheet'
import { useRestorePicker } from './RestoreSheet'
import { ScheduleSheet, scheduleSummary } from './ScheduleSheet'

type Editing = 'schedule' | 'patron' | 'initial' | 'undo-restore' | null

export function SettingsPage() {
  const { settings, ledger } = useData()
  const toast = useToast()
  const update = useUpdate()
  const { canPrompt, install } = useInstall()
  const [editing, setEditing] = useState<Editing>(null)
  const [permission, setPermission] = useState(() =>
    'Notification' in window ? Notification.permission : 'unsupported',
  )
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const restore = useRestorePicker()
  const [checking, setChecking] = useState(false)
  const snapshot = useLiveQuery(() => db.snapshots.get('before-restore'))

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  const backup = async () => {
    const content = JSON.stringify(await createBackup(), null, 2)
    if (await deliverFile(backupFileName(), 'application/json', content)) {
      await updateSettings({ lastBackupAt: new Date().toISOString() })
      toast({ message: t.settings.backupCreated })
    }
  }

  /** Se c'è una versione nuova, la riga diventa il pulsante per installarla. */
  const checkUpdate = async () => {
    setChecking(true)
    try {
      const registration = (await navigator.serviceWorker.getRegistration())!
      await registration.update()
      const incoming = registration.installing
      if (incoming) await new Promise((done) => incoming.addEventListener('statechange', done, { once: true }))
      if (incoming?.state === 'redundant') toast({ message: t.update.failed })
      if (!incoming && !registration.waiting) toast({ message: t.update.latest })
    } catch {
      toast({ message: t.update.failed })
    }
    setChecking(false)
  }

  const exportCsv = async () => {
    await deliverFile(`clockbank-${dateKeyOf(Date.now())}.csv`, 'text/csv', toCsv(ledger))
  }

  return (
    <div className="pb-4">
      <PageHeader title={t.nav.settings} />

      <Section title={t.settings.work}>
        <Card className="divide-y divide-line overflow-hidden">
          <Row icon={CalendarDays} label={t.settings.schedule} detail={scheduleSummary(settings.schedule)} onClick={() => setEditing('schedule')} />
          <Row icon={PartyPopper} label={t.settings.patron} value={settings.patronSaint ? formatMonthDay(settings.patronSaint) : t.settings.none} onClick={() => setEditing('patron')} />
          <Row icon={PiggyBank} label={t.settings.initialBalance} value={<Balance minutes={settings.initialBalance} />} onClick={() => setEditing('initial')} />
        </Card>
      </Section>

      <Section title={t.settings.language}>
        <Segmented<Language>
          label={t.settings.language}
          value={settings.language}
          onChange={(language) => void updateSettings({ language })}
          options={LANGUAGES}
        />
      </Section>

      <Section title={t.settings.appearance}>
        <Segmented<Theme>
          label={t.settings.theme}
          value={settings.theme}
          onChange={(theme) => void updateSettings({ theme })}
          options={[
            { value: 'auto', label: t.settings.themes.auto },
            { value: 'light', label: t.settings.themes.light },
            { value: 'dark', label: t.settings.themes.dark },
          ]}
        />
        <div className="mt-2">
          <Segmented<Background>
            label={t.settings.background}
            value={settings.background}
            onChange={(background) => void updateSettings({ background })}
            options={[
              { value: 'sky', label: t.settings.backgrounds.sky },
              { value: 'plain', label: t.settings.backgrounds.plain },
            ]}
          />
        </div>
      </Section>

      <Section title={t.settings.alerts}>
        <Card className="divide-y divide-line overflow-hidden">
          <label className="flex min-h-14 items-center gap-4 px-5 py-3">
            <BellRing size={20} className="shrink-0 text-primary ticket:text-muted" aria-hidden />
            <span className="flex-1">{t.settings.exitAlert}</span>
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={settings.exitAlert}
              onChange={(e) => void updateSettings({ exitAlert: e.target.checked })}
            />
            <span
              aria-hidden
              className="relative h-8 w-13 shrink-0 rounded-full bg-field transition-colors after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-checked:after:bg-primary-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ticket:inset-ring ticket:inset-ring-(--field-line) ticket:peer-checked:inset-ring-(--primary-deep) ticket:after:bg-card ticket:peer-checked:after:bg-primary-ink"
            />
          </label>
          {settings.exitAlert && permission === 'default' && (
            <div className="px-5 py-3">
              <Button tone="soft" className="w-full" onClick={async () => setPermission(await Notification.requestPermission())}>
                {t.settings.allowNotifications}
              </Button>
            </div>
          )}
        </Card>
        <p className="mt-2 px-1 text-sm text-muted">
          {permission === 'denied' && t.settings.notificationsBlocked}
          {t.settings.alertHint}
        </p>
      </Section>

      <Section title={t.settings.data}>
        <Card className="divide-y divide-line overflow-hidden">
          <Row icon={HardDriveDownload} label={t.settings.createBackup} detail={
            settings.lastBackupAt
              ? t.settings.lastBackup(inSentence(formatFullDay(dateKeyOf(Date.parse(settings.lastBackupAt)))))
              : t.settings.noBackup
          } onClick={() => void backup()} />
          <label className="press flex min-h-14 items-center gap-4 px-5 py-3 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-primary">
            <HardDriveUpload size={20} className="shrink-0 text-primary ticket:text-muted" aria-hidden />
            <span className="flex-1">{t.settings.restore}</span>
            {restore.input}
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </label>
          {snapshot && (
            <Row icon={Undo2} label={t.settings.undoRestore} onClick={() => setEditing('undo-restore')} />
          )}
          <Row icon={FileSpreadsheet} label={t.settings.exportCsv} onClick={() => void exportCsv()} />
        </Card>
        <p className="mt-2 px-1 text-sm text-muted">
          {t.settings.dataHint}
          {persisted === false && t.settings.notPersisted}
        </p>
      </Section>

      {!isStandalone() && (canPrompt || isIos()) && (
        <Section title={t.settings.installation}>
          <Card className="px-5 py-4">
            {canPrompt ? (
              <Button className="w-full" onClick={() => void install()}>
                <SmartphoneNfc size={20} aria-hidden /> {t.settings.install}
              </Button>
            ) : (
              <IosInstallSteps />
            )}
          </Card>
        </Section>
      )}

      <Section title={t.settings.version}>
        <Card className="overflow-hidden">
          <Row
            icon={RefreshCw}
            label={update ? t.update.apply : t.update.check}
            detail={checking && !update ? t.update.checking : `ClockBank ${__APP_VERSION__}`}
            onClick={update ?? (() => void checkUpdate())}
          />
        </Card>
      </Section>

      {editing === 'schedule' && <ScheduleSheet schedule={settings.schedule} onClose={() => setEditing(null)} />}
      {editing === 'patron' && <PatronSheet value={settings.patronSaint} onClose={() => setEditing(null)} />}
      {editing === 'initial' && <InitialBalanceSheet value={settings.initialBalance} onClose={() => setEditing(null)} />}
      {editing === 'undo-restore' && snapshot && (
        <ConfirmSheet
          title={t.settings.undoTitle}
          body={t.settings.undoBody(inSentence(formatFullDay(dateKeyOf(Date.parse(snapshot.takenAt)))), timeOf(Date.parse(snapshot.takenAt)))}
          confirm={t.settings.undoConfirm}
          danger
          dismiss={t.settings.undoDismiss}
          onConfirm={async () => {
            setEditing(null)
            if (await undoRestore()) toast({ message: t.settings.undone })
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {restore.sheet}
    </div>
  )
}

function Row({
  icon: Icon, label, value, detail, onClick,
}: { icon: LucideIcon; label: string; value?: ReactNode; detail?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press flex min-h-14 w-full items-center gap-4 px-5 py-3 text-left">
      <Icon size={20} className="shrink-0 text-primary ticket:text-muted" aria-hidden />
      <span className="flex-1">
        {label}
        {detail && <span className="block text-sm text-muted">{detail}</span>}
      </span>
      {value && <span className="font-semibold whitespace-nowrap">{value}</span>}
      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
    </button>
  )
}

/** Durata con segno opzionale. */
export function SignedDuration({
  label, value, onChange, maxHours,
}: { label: string; value: number; onChange: (minutes: number) => void; maxHours: number }) {
  const [negative, setNegative] = useState(value < 0)
  const magnitude = Math.abs(value)
  return (
    <div className="grid gap-2">
      <div role="group" aria-label={t.settings.sign} className="grid grid-cols-2 gap-2">
        {[false, true].map((isNegative) => (
          <Chip
            key={String(isNegative)}
            active={negative === isNegative}
            onClick={() => {
              setNegative(isNegative)
              onChange(isNegative ? -magnitude : magnitude)
            }}
          >
            {isNegative ? t.settings.negative : t.settings.positive}
          </Chip>
        ))}
      </div>
      <DurationInput label={label} value={magnitude} maxHours={maxHours} onChange={(m) => onChange(negative ? -m : m)} />
    </div>
  )
}

function InitialBalanceSheet({ value, onClose }: { value: number; onClose: () => void }) {
  const [draft, setDraft] = useState(value)
  return (
    <Sheet title={t.settings.initialBalance} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          // -0 e 0 sono lo stesso saldo.
          await updateSettings({ initialBalance: draft || 0 })
          onClose()
        }}
      >
        <SignedDuration label={t.settings.initialBalance} value={draft} onChange={setDraft} maxHours={999} />
        <p className="mt-3 px-1 text-sm text-muted">
          {t.settings.initialHint}
        </p>
        <Button type="submit" className="mt-5 w-full">{t.common.save}</Button>
      </form>
    </Sheet>
  )
}

export function IosInstallSteps() {
  return (
    <ol className="grid gap-3">
      {t.settings.iosSteps.map(([before, strong, after], i) => (
        <li key={i} className="flex items-center gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary">{i + 1}</span>
          <span>
            {before}{strong && <strong>{strong}</strong>}{after}
            {i === 1 && <Share size={18} className="ml-1 inline align-text-bottom text-primary" aria-hidden />}
          </span>
        </li>
      ))}
    </ol>
  )
}
