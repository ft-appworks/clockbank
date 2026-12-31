import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../../components/Toast'
import {
  Balance, Button, DurationInput, DurationPicker, Field, Segmented, Sheet,
} from '../../components/ui'
import { deleteDay, PunchError, saveDay, undo } from '../../data/days-repo'
import { formatDuration } from '../../domain/balance'
import { dayDefaults } from '../../domain/schedule'
import {
  addDays, dateKeyOf, formatFullDay, instantTime, isDateKey, type DateKey,
} from '../../domain/time'
import {
  excludesTimes, MAX_NOTE, resolveTimes, validateDraft, type DayDraft,
} from '../../domain/validation'
import { ABSENCES, dayResult, type AbsenceKind, type WorkDay } from '../../domain/workday'
import { useData } from '../../hooks/useData'

export type EditorTarget = { day: WorkDay } | { newDate: DateKey }

export const BREAK_PRESETS = [0, 30, 45, 60]
const TARGET_PRESETS = [480, 240, 0]

export function DayEditor({ target, onClose }: { target: EditorTarget; onClose: () => void }) {
  const [current, setCurrent] = useState(target)
  const key = 'day' in current ? current.day.date : 'new'
  return (
    <EditorForm key={key} target={current} onClose={onClose} onOpen={(day) => setCurrent({ day })} />
  )
}

function EditorForm({
  target, onClose, onOpen,
}: { target: EditorTarget; onClose: () => void; onOpen: (day: WorkDay) => void }) {
  const { days, settings } = useData()
  const toast = useToast()
  const original = 'day' in target ? target.day : null
  const [draft, setDraft] = useState<DayDraft>(() =>
    original
      ? {
          date: original.date,
          inTime: original.clockIn ? instantTime(original.clockIn) : '',
          outTime: original.clockOut ? instantTime(original.clockOut) : '',
          breakMinutes: original.breakMinutes,
          targetMinutes: original.targetMinutes,
          absence: original.absence,
          note: original.note,
        }
      : {
          date: 'newDate' in target ? target.newDate : '',
          inTime: '',
          outTime: '',
          ...dayDefaults('newDate' in target ? target.newDate : dateKeyOf(Date.now()), settings),
          note: '',
        },
  )
  const [customBreak, setCustomBreak] = useState(!BREAK_PRESETS.includes(draft.breakMinutes))
  const [customTarget, setCustomTarget] = useState(!TARGET_PRESETS.includes(draft.targetMinutes))
  const [attempted, setAttempted] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [touched, setTouched] = useState(Boolean(original))

  const change = (patch: Partial<DayDraft>) => {
    setFailure(null)
    if ('breakMinutes' in patch || 'targetMinutes' in patch || 'absence' in patch) setTouched(true)
    setDraft((d) => ({ ...d, ...patch }))
  }
  /** Finché non tocchi pausa, ore o tipo, una giornata nuova segue l'orario della data scelta. */
  const changeDate = (date: string) => {
    if (touched || !isDateKey(date)) return change({ date })
    const defaults = dayDefaults(date, settings)
    setFailure(null)
    setCustomBreak(!BREAK_PRESETS.includes(defaults.breakMinutes))
    setCustomTarget(!TARGET_PRESETS.includes(defaults.targetMinutes))
    setDraft((d) => ({ ...d, date, ...defaults }))
  }
  const { absence } = draft
  const allDayOff = excludesTimes(absence)

  const others = days.filter((d) => d.date !== original?.date)
  const existing = others.find((d) => d.date === draft.date)
  const problem = failure ?? validateDraft(draft, others, Date.now())
  const times = resolveTimes(draft)
  const nextDay = !('error' in times) && times.nextDay
  const result =
    problem || 'error' in times
      ? null
      : dayResult({ ...draft, ...times, plannedEarlyMinutes: null, createdAt: '', updatedAt: '', deletedAt: null })

  const save = async () => {
    setAttempted(true)
    if (problem || existing || saving) return
    setSaving(true)
    try {
      await saveDay(draft, original?.date ?? null)
      toast({ message: 'Giornata salvata' })
      onClose()
    } catch (error) {
      setFailure(error instanceof PunchError ? error.message : 'Salvataggio non riuscito. Riprova.')
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!original) return
    const change = await deleteDay(original.date)
    onClose()
    if (!change) return
    toast({
      message: 'Giornata eliminata',
      durationMs: 10_000,
      action: { label: 'Annulla', run: () => void undo(change) },
    })
  }

  return (
    <Sheet title={original ? formatFullDay(original.date) : 'Aggiungi giornata'} onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label="Data">
          <input
            type="date"
            className="field"
            max={absence ? undefined : dateKeyOf(Date.now())}
            value={draft.date}
            onChange={(e) => changeDate(e.target.value)}
          />
        </Field>

        {existing && (
          <div className="rounded-2xl bg-warn-soft p-4 text-sm text-warn">
            <p className="font-medium">Per questa data esiste già una giornata.</p>
            {!original && (
              <button type="button" className="mt-1 min-h-11 font-semibold underline underline-offset-4" onClick={() => onOpen(existing)}>
                Apri la giornata esistente
              </button>
            )}
          </div>
        )}

        <Field label="Tipo di giornata">
          <select
            className="field"
            value={absence?.kind ?? 'lavoro'}
            onChange={(e) => {
              const kind = e.target.value as AbsenceKind | 'lavoro'
              change({ absence: kind === 'lavoro' ? null : { kind, minutes: null } })
            }}
          >
            <option value="lavoro">Lavoro</option>
            {(Object.keys(ABSENCES) as AbsenceKind[]).map((kind) => (
              <option key={kind} value={kind}>{ABSENCES[kind].label}</option>
            ))}
          </select>
        </Field>

        {absence && ABSENCES[absence.kind].hourly && (
          <div className="grid gap-2">
            <Segmented
              label="Durata dell'assenza"
              value={absence.minutes === null ? 'day' : 'hours'}
              onChange={(v) => change({ absence: { ...absence, minutes: v === 'day' ? null : 120 } })}
              options={[{ value: 'day', label: 'Giornata intera' }, { value: 'hours', label: 'A ore' }]}
            />
            {absence.minutes !== null && (
              <DurationInput
                label={`Ore di ${ABSENCES[absence.kind].label.toLowerCase()}`}
                value={absence.minutes}
                onChange={(minutes) => change({ absence: { ...absence, minutes } })}
              />
            )}
          </div>
        )}

        {!allDayOff && (<>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ingresso">
            <input type="time" className="field" value={draft.inTime} onChange={(e) => change({ inTime: e.target.value })} />
          </Field>
          <Field label="Uscita" hint={nextDay && '+1 giorno'}>
            <input type="time" className="field" value={draft.outTime} onChange={(e) => change({ outTime: e.target.value })} />
          </Field>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Pausa pranzo (minuti)</p>
          <DurationPicker
            label="Pausa pranzo"
            presets={BREAK_PRESETS}
            format={String}
            value={draft.breakMinutes}
            custom={customBreak}
            onCustom={setCustomBreak}
            onChange={(breakMinutes) => change({ breakMinutes })}
            maxHours={4}
          />
        </div>
        </>)}

        {absence?.kind !== 'festivita' && (
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Ore dovute</p>
          <DurationPicker
            label="Ore dovute"
            presets={TARGET_PRESETS}
            format={(m) => (m ? `${m / 60}h` : '0')}
            value={draft.targetMinutes}
            custom={customTarget}
            onCustom={setCustomTarget}
            onChange={(targetMinutes) => change({ targetMinutes })}
          />
          {!absence && (
            <p className="mt-1.5 text-sm text-muted">4h per mezza giornata, 0 se tutto il lavoro è straordinario.</p>
          )}
        </div>
        )}

        <Field label="Note">
          <textarea
            className="field min-h-20 resize-none py-3"
            rows={2}
            maxLength={MAX_NOTE}
            value={draft.note}
            onChange={(e) => change({ note: e.target.value })}
          />
        </Field>

        <div aria-live="polite">
          {result ? (
            <div className="flex items-center justify-between rounded-2xl bg-field px-4 py-3">
              {allDayOff ? (
                <span>{result.balance ? 'Dalla banca ore' : 'La banca ore non cambia'}</span>
              ) : (
                <span>Lavorato <strong>{formatDuration(result.worked)}</strong></span>
              )}
              <Balance minutes={result.balance} short className="text-lg" />
            </div>
          ) : problem && attempted ? (
            <p role="alert" className="rounded-2xl bg-neg-soft px-4 py-3 font-medium text-neg">{problem}</p>
          ) : (
            !problem && (
              <p className="rounded-2xl bg-field px-4 py-3 text-muted">
                Finché mancano gli orari la giornata non conta nel saldo.
              </p>
            )
          )}
        </div>

        <div className="flex gap-2">
          {original && (
            <Button tone="danger" onClick={() => void remove()}>
              <Trash2 size={18} aria-hidden /> Elimina
            </Button>
          )}
          <Button type="submit" className="flex-1" disabled={saving || Boolean(existing)}>Salva</Button>
        </div>
      </form>
    </Sheet>
  )
}

/** Giorno più recente ancora libero, come proposta per un inserimento manuale. */
export function suggestDate(days: WorkDay[], today: DateKey): DateKey {
  const taken = new Set(days.map((d) => d.date))
  for (let i = 0; i < 31; i++) {
    const date = addDays(today, -i)
    if (!taken.has(date)) return date
  }
  return today
}
