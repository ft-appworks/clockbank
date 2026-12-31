import { ArrowRight, CalendarPlus, Download } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../../components/Toast'
import { Balance, Button, Chip, DurationInput, DurationPicker, Field, Sheet } from '../../components/ui'
import { exitIcs, googleCalendarUrl } from '../../data/calendar'
import { setBreak } from '../../data/days-repo'
import { deliverFile } from '../../data/files'
import { updateSettings } from '../../data/settings-repo'
import { formatDuration } from '../../domain/balance'
import { simulateEarlyExit } from '../../domain/early-exit'
import { addMinutes, instantMs, instantTime, romeInstant, timeOf, type DateKey, type Instant } from '../../domain/time'
import { expectedExit, type WorkDay } from '../../domain/workday'
import { useData } from '../../hooks/useData'
import { isIos } from '../../hooks/useInstall'
import { useNow } from '../../hooks/useNow'
import { BREAK_PRESETS } from '../history/DayEditor'

const EARLY_PRESETS = [15, 30, 45, 60]

export function EarlyExitSheet({ day, today, onClose }: { day: WorkDay | null; today: DateKey; onClose: () => void }) {
  const { total, settings } = useData()
  const now = useNow(10_000)
  const [minutes, setMinutes] = useState(30)
  const [custom, setCustom] = useState(false)
  const [assumedIn, setAssumedIn] = useState(() => timeOf(Date.now()))

  const assumed = romeInstant(today, assumedIn)
  const ordinary =
    (day && expectedExit(day)) ??
    (assumed && addMinutes(assumed, settings.targetMinutes + settings.breakMinutes))
  const sim = ordinary && simulateEarlyExit({ ordinary, balance: total, minutes, nowMs: now })
  const leavingNow = ordinary ? Math.max(0, Math.ceil((instantMs(ordinary) - now) / 60_000)) : 0

  return (
    <Sheet title="Esci prima" onClose={onClose}>
      {!day && (
        <div className="mb-4">
          <Field label="Se entri alle">
            <input type="time" className="field" value={assumedIn} onChange={(e) => setAssumedIn(e.target.value)} />
          </Field>
        </div>
      )}
      <p className="mb-1.5 text-sm font-medium text-muted">Minuti da usare</p>
      <div role="group" aria-label="Minuti da usare" className="flex gap-2">
        {EARLY_PRESETS.map((p) => (
          <Chip
            key={p}
            className="flex-1"
            active={!custom && minutes === p}
            onClick={() => {
              setCustom(false)
              setMinutes(p)
            }}
          >
            {p}
          </Chip>
        ))}
        <Chip className="flex-[1.3]" active={custom} onClick={() => setCustom(true)}>Altro</Chip>
      </div>
      {custom && (
        <div className="mt-2">
          <DurationInput label="Minuti da usare" value={minutes} onChange={setMinutes} maxHours={8} />
        </div>
      )}

      {sim && (
        <div aria-live="polite">
          <div className="mt-5 flex items-center justify-between rounded-3xl bg-field p-5">
            <div>
              <p className="text-sm text-muted">Ordinaria</p>
              <p className="text-3xl font-semibold text-muted">{instantTime(sim.ordinary)}</p>
            </div>
            <ArrowRight className="text-muted" aria-hidden />
            <div className="text-right">
              <p className="text-sm text-muted">Anticipata</p>
              <p data-testid="early-exit" className="text-4xl font-bold text-primary">{instantTime(sim.early)}</p>
            </div>
          </div>
          <dl className="mt-4 grid gap-2 px-1">
            <div className="flex justify-between">
              <dt className="text-muted">Saldo attuale</dt>
              <dd><Balance minutes={total} /></dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Saldo residuo previsto</dt>
              <dd data-testid="residual"><Balance minutes={sim.residual} /></dd>
            </div>
          </dl>
          {sim.overdrawn && (
            <p className="mt-4 rounded-2xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">
              Useresti più minuti di quelli disponibili: il saldo andrebbe in negativo.
            </p>
          )}
          {day && sim.passed && (
            <p className="mt-4 rounded-2xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">
              {leavingNow > 0
                ? `Questo orario è già passato. Uscendo adesso useresti ${formatDuration(leavingNow)}.`
                : "L'orario di uscita ordinario è già passato."}
            </p>
          )}
        </div>
      )}
      <p className="mt-4 px-1 text-sm text-muted">
        È una simulazione. Il saldo cambia solo quando timbri l'uscita.
      </p>
    </Sheet>
  )
}

export function BreakSheet({ day, onClose }: { day: WorkDay; onClose: () => void }) {
  const toast = useToast()
  const [value, setValue] = useState(day.breakMinutes)
  const [custom, setCustom] = useState(!BREAK_PRESETS.includes(day.breakMinutes))
  const exit = expectedExit({ ...day, breakMinutes: value })
  return (
    <Sheet title="Pausa di questa giornata" onClose={onClose}>
      <DurationPicker
        label="Pausa pranzo"
        presets={BREAK_PRESETS}
        format={String}
        value={value}
        custom={custom}
        onCustom={setCustom}
        onChange={setValue}
        maxHours={4}
      />
      <p className="mt-4 px-1 text-muted">
        {value === 0 ? 'Senza pausa' : `Pausa di ${value} minuti`}
        {exit && <>: uscita prevista alle <strong className="text-ink">{instantTime(exit)}</strong></>}
      </p>
      <Button
        className="mt-5 w-full"
        onClick={async () => {
          await setBreak(day.date, Math.min(value, 240))
          toast({ message: 'Pausa aggiornata' })
          onClose()
        }}
      >
        Salva
      </Button>
    </Sheet>
  )
}

export function ReminderSheet({ date, exit, onClose }: { date: DateKey; exit: Instant; onClose: () => void }) {
  const remember = () => updateSettings({ calendarReminder: { date, exit } })
  const google = (
    <a
      key="google"
      href={googleCalendarUrl(exit)}
      target="_blank"
      rel="noreferrer"
      onClick={() => {
        void remember()
        onClose()
      }}
      className="press flex min-h-14 items-center gap-3 rounded-2xl bg-field px-4 font-semibold"
    >
      <CalendarPlus size={20} className="text-primary" aria-hidden /> Google Calendar
    </a>
  )
  const file = (
    <button
      key="file"
      type="button"
      onClick={async () => {
        if (await deliverFile(`uscita-${date}.ics`, 'text/calendar', exitIcs(date, exit))) {
          await remember()
          onClose()
        }
      }}
      className="press flex min-h-14 items-center gap-3 rounded-2xl bg-field px-4 text-left font-semibold"
    >
      <Download size={20} className="text-primary" aria-hidden />
      {isIos() ? 'Calendario di iPhone' : 'File per il calendario (.ics)'}
    </button>
  )
  return (
    <Sheet title={`Promemoria per le ${instantTime(exit)}`} onClose={onClose}>
      <p className="mb-4 text-muted">
        Il calendario ti avvisa anche quando questa app è chiusa. Se poi cambi ingresso o pausa,
        l'evento va aggiornato a mano.
      </p>
      <div className="grid gap-2">{isIos() ? [file, google] : [google, file]}</div>
    </Sheet>
  )
}
