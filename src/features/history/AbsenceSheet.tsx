import { useState } from 'react'
import { useToast } from '../../components/Toast'
import { Button, Chip, DurationInput, Field, Segmented, Sheet } from '../../components/ui'
import { addAbsences, PunchError, undo, type AbsenceOutcome } from '../../data/days-repo'
import type { DateKey } from '../../domain/time'
import { ABSENCES, type AbsenceKind } from '../../domain/workday'

const KINDS = ['ferie', 'permesso', 'malattia', 'recupero'] as const

const EFFECT: Record<(typeof KINDS)[number], string> = {
  ferie: 'La banca ore non cambia.',
  permesso: 'La banca ore non cambia: quelle ore non sono dovute.',
  malattia: 'La banca ore non cambia.',
  recupero: 'Le ore dovute di ogni giorno vengono scalate dalla banca ore.',
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function skippedText({ holidays, daysOff, existing }: AbsenceOutcome['skipped']): string {
  return [
    holidays && plural(holidays, 'festivo', 'festivi'),
    daysOff && `${daysOff} senza ore dovute`,
    existing && plural(existing, 'già registrato', 'già registrati'),
  ].filter(Boolean).join(', ')
}

/** Segna un'assenza per un giorno o per un periodo. */
export function AbsenceSheet({ from: initial, onClose }: { from: DateKey; onClose: () => void }) {
  const toast = useToast()
  const [kind, setKind] = useState<(typeof KINDS)[number]>('ferie')
  const [from, setFrom] = useState(initial)
  const [to, setTo] = useState(initial)
  const [hourly, setHourly] = useState(false)
  const [minutes, setMinutes] = useState(120)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const partial = hourly && ABSENCES[kind].hourly
  const { label } = ABSENCES[kind as AbsenceKind]

  const save = async () => {
    if (saving) return
    if (partial && minutes === 0) return setError('Indica quante ore.')
    setSaving(true)
    try {
      const { changes, skipped } = await addAbsences({
        absence: { kind, minutes: partial ? minutes : null }, from, to,
      })
      const left = skippedText(skipped)
      if (!changes.length) {
        setError(`Nessun giorno da segnare: ${left}.`)
        setSaving(false)
        return
      }
      toast({
        message: `${label}: ${plural(changes.length, 'giorno segnato', 'giorni segnati')}${left && `. Saltati: ${left}`}`,
        durationMs: 10_000,
        action: {
          label: 'Annulla',
          run: async () => {
            for (const change of changes) await undo(change)
          },
        },
      })
      onClose()
    } catch (e) {
      setError(e instanceof PunchError ? e.message : 'Salvataggio non riuscito. Riprova.')
      setSaving(false)
    }
  }

  return (
    <Sheet title="Segna assenza" onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div role="group" aria-label="Tipo di assenza" className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <Chip key={k} active={k === kind} onClick={() => { setKind(k); setError(null) }}>
              {ABSENCES[k].label}
            </Chip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dal">
            <input
              type="date" className="field" value={from} required
              onChange={(e) => {
                setFrom(e.target.value)
                if (e.target.value > to) setTo(e.target.value)
                setError(null)
              }}
            />
          </Field>
          <Field label="Al">
            <input type="date" className="field" value={to} min={from} required onChange={(e) => { setTo(e.target.value); setError(null) }} />
          </Field>
        </div>
        {ABSENCES[kind].hourly && (
          <div className="grid gap-2">
            <Segmented
              label="Durata"
              value={hourly ? 'hours' : 'day'}
              onChange={(v) => setHourly(v === 'hours')}
              options={[{ value: 'day', label: 'Giornata intera' }, { value: 'hours', label: 'A ore' }]}
            />
            {partial && <DurationInput label={`Ore di ${label.toLowerCase()} al giorno`} value={minutes} onChange={setMinutes} />}
          </div>
        )}
        {error ? (
          <p role="alert" className="rounded-2xl bg-neg-soft px-4 py-3 font-medium text-neg">{error}</p>
        ) : (
          <p className="px-1 text-sm text-muted">
            {EFFECT[kind]} Festivi, giorni senza ore dovute e giornate già registrate vengono saltati.
          </p>
        )}
        <Button type="submit" disabled={saving}>Segna {label.toLowerCase()}</Button>
      </form>
    </Sheet>
  )
}
