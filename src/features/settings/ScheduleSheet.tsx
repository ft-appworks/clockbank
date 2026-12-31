import { useState } from 'react'
import { Button, Chip, DurationInput, Sheet } from '../../components/ui'
import { updateSettings } from '../../data/settings-repo'
import { formatDuration } from '../../domain/balance'
import { WEEKDAYS, type DaySchedule, type WeekSchedule } from '../../domain/schedule'
import { LIMITS } from '../../domain/validation'

const describe = ({ targetMinutes, breakMinutes }: DaySchedule) =>
  targetMinutes === 0
    ? 'Nessuna ora dovuta'
    : `${formatDuration(targetMinutes)}${breakMinutes ? `, pausa ${breakMinutes} min` : ', senza pausa'}`

/** Riassunto di una riga per le Impostazioni. */
export function scheduleSummary(schedule: WeekSchedule): string {
  const [monday] = schedule
  const same = schedule.slice(0, 5).every(
    (d) => d.targetMinutes === monday!.targetMinutes && d.breakMinutes === monday!.breakMinutes,
  )
  return same ? `Lun-ven: ${describe(monday!)}` : 'Diverso nei giorni della settimana'
}

export function ScheduleSheet({ schedule, onClose }: { schedule: WeekSchedule; onClose: () => void }) {
  const [draft, setDraft] = useState(schedule)
  const [selected, setSelected] = useState(0)
  const day = draft[selected]!
  const change = (patch: Partial<DaySchedule>) =>
    setDraft((d) => d.map((s, i) => (i === selected ? { ...s, ...patch } : s)))

  return (
    <Sheet title="Orario settimanale" onClose={onClose}>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault()
          await updateSettings({
            schedule: draft.map((d) => ({
              targetMinutes: Math.min(d.targetMinutes, LIMITS.target),
              breakMinutes: Math.min(d.breakMinutes, LIMITS.break),
            })),
          })
          onClose()
        }}
      >
        <div role="group" aria-label="Giorno" className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((name, i) => (
            <Chip key={name} active={i === selected} className="px-0!" aria-label={name} onClick={() => setSelected(i)}>
              {name.slice(0, 1)}
            </Chip>
          ))}
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Ore dovute il {WEEKDAYS[selected]!.toLowerCase()}</p>
          <DurationInput label="Ore dovute" value={day.targetMinutes} onChange={(targetMinutes) => change({ targetMinutes })} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Pausa pranzo</p>
          <DurationInput label="Pausa pranzo" value={day.breakMinutes} maxHours={4} onChange={(breakMinutes) => change({ breakMinutes })} />
        </div>
        <Button tone="soft" onClick={() => setDraft((d) => d.map((s, i) => (i < 5 ? { ...day } : s)))}>
          Applica da lunedì a venerdì
        </Button>
        <ul className="rounded-2xl bg-field px-4 py-2 text-sm">
          {draft.map((d, i) => (
            <li key={WEEKDAYS[i]} className="flex justify-between gap-3 py-1">
              <span className="font-medium">{WEEKDAYS[i]}</span>
              <span className="text-muted">{describe(d)}</span>
            </li>
          ))}
        </ul>
        <p className="px-1 text-sm text-muted">
          Vale dalla prossima timbratura d'ingresso. Le giornate già registrate non cambiano.
        </p>
        <Button type="submit">Salva</Button>
      </form>
    </Sheet>
  )
}
