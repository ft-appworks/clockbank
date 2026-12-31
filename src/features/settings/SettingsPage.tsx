import {
  BellRing, ChevronRight, Clock, Coffee, FileSpreadsheet, HardDriveDownload, HardDriveUpload,
  PiggyBank, Share, SmartphoneNfc, Undo2, type LucideIcon,
} from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ReactNode } from 'react'
import { useToast } from '../../components/Toast'
import { Balance, Button, Card, Chip, ConfirmSheet, cx, DurationInput, PageTitle, Section, Segmented, Sheet } from '../../components/ui'
import { backupFileName, createBackup, undoRestore } from '../../data/backup'
import { toCsv } from '../../data/csv'
import { db, type Theme } from '../../data/db'
import { deliverFile } from '../../data/files'
import { updateSettings } from '../../data/settings-repo'
import { formatDuration } from '../../domain/balance'
import { dateKeyOf, formatFullDay, timeOf } from '../../domain/time'
import { useData } from '../../hooks/useData'
import { isIos, isStandalone, useInstall } from '../../hooks/useInstall'
import { useRestorePicker } from './RestoreSheet'

type Editing = 'target' | 'break' | 'initial' | 'undo-restore' | null

export function SettingsPage() {
  const { settings, ledger } = useData()
  const toast = useToast()
  const { canPrompt, install } = useInstall()
  const [editing, setEditing] = useState<Editing>(null)
  const [permission, setPermission] = useState(() =>
    'Notification' in window ? Notification.permission : 'unsupported',
  )
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const restore = useRestorePicker()
  const snapshot = useLiveQuery(() => db.snapshots.get('before-restore'))

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  const backup = async () => {
    const content = JSON.stringify(await createBackup(), null, 2)
    if (await deliverFile(backupFileName(), 'application/json', content)) {
      await updateSettings({ lastBackupAt: new Date().toISOString() })
      toast({ message: 'Backup creato' })
    }
  }

  const exportCsv = async () => {
    await deliverFile(`timbrature-${dateKeyOf(Date.now())}.csv`, 'text/csv', toCsv(ledger))
  }

  return (
    <div className="pb-4">
      <PageTitle>Impostazioni</PageTitle>

      <Section title="Lavoro">
        <Card className="divide-y divide-line overflow-hidden">
          <Row icon={Clock} label="Ore lavorative giornaliere" value={formatDuration(settings.targetMinutes)} onClick={() => setEditing('target')} />
          <Row icon={Coffee} label="Pausa pranzo" value={`${settings.breakMinutes} min`} onClick={() => setEditing('break')} />
          <Row icon={PiggyBank} label="Saldo iniziale" value={<Balance minutes={settings.initialBalance} />} onClick={() => setEditing('initial')} />
        </Card>
      </Section>

      <Section title="Aspetto">
        <Segmented<Theme>
          label="Tema"
          value={settings.theme}
          onChange={(theme) => void updateSettings({ theme })}
          options={[
            { value: 'auto', label: 'Automatico' },
            { value: 'light', label: 'Chiaro' },
            { value: 'dark', label: 'Scuro' },
          ]}
        />
      </Section>

      <Section title="Avvisi">
        <Card className="divide-y divide-line overflow-hidden">
          <label className="flex min-h-14 items-center gap-4 px-5 py-3">
            <BellRing size={20} className="shrink-0 text-primary" aria-hidden />
            <span className="flex-1">Avviso all'orario di uscita</span>
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={settings.exitAlert}
              onChange={(e) => void updateSettings({ exitAlert: e.target.checked })}
            />
            <span
              aria-hidden
              className="relative h-8 w-13 shrink-0 rounded-full bg-field transition-colors after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
            />
          </label>
          {settings.exitAlert && permission === 'default' && (
            <div className="px-5 py-3">
              <Button tone="soft" className="w-full" onClick={async () => setPermission(await Notification.requestPermission())}>
                Consenti anche le notifiche di sistema
              </Button>
            </div>
          )}
        </Card>
        <p className="mt-2 px-1 text-sm text-muted">
          {permission === 'denied' && 'Le notifiche di sistema sono bloccate nelle impostazioni del telefono. '}
          L'avviso arriva se l'app è aperta. Per riceverlo anche ad app chiusa usa "Aggiungi al
          calendario" nella Home.
        </p>
      </Section>

      <Section title="Dati">
        <Card className="divide-y divide-line overflow-hidden">
          <Row icon={HardDriveDownload} label="Crea backup" detail={
            settings.lastBackupAt
              ? `Ultimo: ${formatFullDay(dateKeyOf(Date.parse(settings.lastBackupAt))).toLowerCase()}`
              : 'Nessun backup finora'
          } onClick={() => void backup()} />
          <label className="press flex min-h-14 items-center gap-4 px-5 py-3 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-primary">
            <HardDriveUpload size={20} className="shrink-0 text-primary" aria-hidden />
            <span className="flex-1">Ripristina da un backup</span>
            {restore.input}
            <ChevronRight size={18} className="text-muted" aria-hidden />
          </label>
          {snapshot && (
            <Row icon={Undo2} label="Annulla l'ultimo ripristino" onClick={() => setEditing('undo-restore')} />
          )}
          <Row icon={FileSpreadsheet} label="Esporta per Excel (CSV)" onClick={() => void exportCsv()} />
        </Card>
        <p className="mt-2 px-1 text-sm text-muted">
          I dati restano solo su questo telefono. Salva il backup altrove, per esempio su iCloud Drive,
          Google Drive o via email.
          {persisted === false && ' Il sistema non ha garantito la conservazione permanente: installa l\'app e fai backup regolari.'}
        </p>
      </Section>

      {!isStandalone() && (canPrompt || isIos()) && (
        <Section title="Installazione">
          <Card className="px-5 py-4">
            {canPrompt ? (
              <Button className="w-full" onClick={() => void install()}>
                <SmartphoneNfc size={20} aria-hidden /> Installa l'app
              </Button>
            ) : (
              <IosInstallSteps />
            )}
          </Card>
        </Section>
      )}

      <p className="mt-8 text-center text-sm text-muted">Timbrature {__APP_VERSION__}</p>

      {editing === 'target' && (
        <MinutesSheet
          title="Ore lavorative giornaliere"
          note="Vale dalla prossima timbratura d'ingresso. Le giornate già registrate non cambiano."
          value={settings.targetMinutes}
          maxHours={16}
          onSave={(targetMinutes) => updateSettings({ targetMinutes: Math.min(targetMinutes, 960) })}
          onClose={() => setEditing(null)}
        />
      )}
      {editing === 'break' && (
        <MinutesSheet
          title="Pausa pranzo"
          note="Vale dalla prossima timbratura d'ingresso. Le giornate già registrate non cambiano."
          value={settings.breakMinutes}
          maxHours={4}
          onSave={(breakMinutes) => updateSettings({ breakMinutes: Math.min(breakMinutes, 240) })}
          onClose={() => setEditing(null)}
        />
      )}
      {editing === 'initial' && (
        <MinutesSheet
          title="Saldo iniziale"
          note="Ore già accumulate prima di usare l'app. Si sommano al saldo complessivo e al progressivo."
          value={settings.initialBalance}
          signed
          maxHours={999}
          onSave={(initialBalance) => updateSettings({ initialBalance })}
          onClose={() => setEditing(null)}
        />
      )}
      {editing === 'undo-restore' && snapshot && (
        <ConfirmSheet
          title="Annullare il ripristino?"
          body={`I dati tornano a com'erano ${formatFullDay(dateKeyOf(Date.parse(snapshot.takenAt))).toLowerCase()} alle ${timeOf(Date.parse(snapshot.takenAt))}. Le timbrature registrate o modificate dopo quel momento andranno perse.`}
          confirm="Annulla il ripristino"
          danger
          dismiss="Mantieni i dati attuali"
          onConfirm={async () => {
            setEditing(null)
            if (await undoRestore()) toast({ message: 'Dati riportati a prima del ripristino' })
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
      <Icon size={20} className="shrink-0 text-primary" aria-hidden />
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
      <div role="group" aria-label="Segno" className="grid grid-cols-2 gap-2">
        {[false, true].map((isNegative) => (
          <Chip
            key={String(isNegative)}
            active={negative === isNegative}
            onClick={() => {
              setNegative(isNegative)
              onChange(isNegative ? -magnitude : magnitude)
            }}
          >
            {isNegative ? 'In negativo (-)' : 'In positivo (+)'}
          </Chip>
        ))}
      </div>
      <DurationInput label={label} value={magnitude} maxHours={maxHours} onChange={(m) => onChange(negative ? -m : m)} />
    </div>
  )
}

function MinutesSheet({
  title, note, value, signed, maxHours, onSave, onClose,
}: {
  title: string
  note: string
  value: number
  signed?: boolean
  maxHours: number
  onSave: (minutes: number) => Promise<void>
  onClose: () => void
}) {
  const [draft, setDraft] = useState(value)
  const Input = signed ? SignedDuration : DurationInput
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          // -0 e 0 sono lo stesso saldo.
          await onSave(draft || 0)
          onClose()
        }}
      >
        <Input label={title} value={draft} onChange={setDraft} maxHours={maxHours} />
        <p className="mt-3 px-1 text-sm text-muted">{note}</p>
        <Button type="submit" className="mt-5 w-full">Salva</Button>
      </form>
    </Sheet>
  )
}

export function IosInstallSteps({ className }: { className?: string }) {
  return (
    <ol className={cx('grid gap-3', className)}>
      {[
        <>Apri questa pagina in <strong>Safari</strong></>,
        <>Tocca <strong>Condividi</strong> <Share size={18} className="inline align-text-bottom text-primary" aria-hidden /></>,
        <>Scegli <strong>Aggiungi alla schermata Home</strong></>,
        <>Apri Timbrature dalla nuova icona</>,
      ].map((step, i) => (
        <li key={i} className="flex items-center gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary">{i + 1}</span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}
