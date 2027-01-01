import { useState } from 'react'
import { useToast } from '../../components/Toast'
import { Button, Chip, DurationInput, Field, Segmented, Sheet } from '../../components/ui'
import { addAbsences, PunchError, undoAll, type AbsenceOutcome } from '../../data/days-repo'
import type { DateKey } from '../../domain/time'
import { MAX_NOTE } from '../../domain/validation'
import { absenceLabel, HOURLY_ABSENCES } from '../../domain/workday'
import { t } from '../../i18n'

const KINDS = ['ferie', 'permesso', 'malattia', 'recupero', 'riposo', 'altro'] as const

function skippedText({ holidays, daysOff, existing }: AbsenceOutcome['skipped']): string {
  return [
    holidays && t.absence.skippedHolidays(holidays),
    daysOff && t.absence.skippedDaysOff(daysOff),
    existing && t.absence.skippedExisting(existing),
  ].filter(Boolean).join(', ')
}

/** Segna un'assenza per un giorno o per un periodo, anche futuro. */
export function AbsenceSheet({ from: initial, onClose }: { from: DateKey; onClose: () => void }) {
  const toast = useToast()
  const [kind, setKind] = useState<(typeof KINDS)[number]>('ferie')
  const [from, setFrom] = useState(initial)
  const [to, setTo] = useState(initial)
  const [hourly, setHourly] = useState(false)
  const [minutes, setMinutes] = useState(120)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const canBeHourly = HOURLY_ABSENCES.has(kind)
  const partial = hourly && canBeHourly
  const label = absenceLabel(kind)

  const save = async () => {
    if (saving) return
    if (partial && minutes === 0) return setError(t.absence.missingHours)
    setSaving(true)
    try {
      const { changes, skipped } = await addAbsences({
        absence: { kind, minutes: partial ? minutes : null }, from, to, note,
      })
      const left = skippedText(skipped)
      if (!changes.length) {
        setError(t.absence.nothing(left))
        setSaving(false)
        return
      }
      toast({
        message: t.absence.marked(label, changes.length) + (left && t.absence.skipped(left)),
        durationMs: 10_000,
        action: { label: t.common.cancel, run: () => void undoAll(changes) },
      })
      onClose()
    } catch (e) {
      setError(e instanceof PunchError ? e.message : t.common.saveFailed)
      setSaving(false)
    }
  }

  return (
    <Sheet title={t.common.markAbsence} unsaved={kind !== 'ferie' || hourly || note !== '' || from !== initial || to !== initial} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid gap-4">
        <div role="group" aria-label={t.absence.type} className="grid grid-cols-3 gap-2">
          {KINDS.map((k) => (
            <Chip key={k} active={k === kind} className="px-1! text-sm!" onClick={() => { setKind(k); setError(null) }}>
              {absenceLabel(k)}
            </Chip>
          ))}
        </div>
        <div className="grid gap-3 min-[350px]:grid-cols-2">
          <Field label={t.absence.from}>
            <input
              type="date" className="field" value={from} required
              onChange={(e) => {
                setFrom(e.target.value)
                if (e.target.value > to) setTo(e.target.value)
                setError(null)
              }}
            />
          </Field>
          <Field label={t.absence.to}>
            <input type="date" className="field" value={to} min={from} required onChange={(e) => { setTo(e.target.value); setError(null) }} />
          </Field>
        </div>
        {canBeHourly && (
          <div className="grid gap-2">
            <Segmented
              label={t.absence.duration}
              value={hourly ? 'hours' : 'day'}
              onChange={(v) => setHourly(v === 'hours')}
              options={[{ value: 'day', label: t.common.wholeDay }, { value: 'hours', label: t.common.byHours }]}
            />
            {partial && <DurationInput label={t.absence.hoursPerDay} value={minutes} onChange={setMinutes} />}
          </div>
        )}
        <Field label={t.absence.note}>
          <input
            type="text" className="field" value={note} maxLength={MAX_NOTE} placeholder={t.absence.noteExample}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <p className="px-1 text-sm text-muted">{t.absence.effect[kind]} {t.absence.skipRule}</p>
        </div>
        <div className="sheet-actions mt-4">
          {error && <p role="alert" className="rounded-2xl bg-neg-soft px-4 py-3 font-medium text-neg">{error}</p>}
          <Button type="submit" disabled={saving}>{t.absence.mark(label)}</Button>
        </div>
      </form>
    </Sheet>
  )
}
