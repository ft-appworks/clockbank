import { useState } from 'react'
import { Button, Chip, DurationInput, Sheet } from '../../components/ui'
import { updateSettings } from '../../data/settings-repo'
import { formatDuration } from '../../domain/balance'
import type { DaySchedule, WeekSchedule } from '../../domain/schedule'
import { weekdayNames } from '../../domain/time'
import { LIMITS } from '../../domain/validation'
import { t } from '../../i18n'

const describe = ({ targetMinutes, breakMinutes }: DaySchedule) =>
  targetMinutes === 0
    ? t.schedule.noDue
    : breakMinutes
      ? t.schedule.withBreak(formatDuration(targetMinutes), breakMinutes)
      : t.schedule.withoutBreak(formatDuration(targetMinutes))

/** Riassunto di una riga per le Impostazioni. */
export function scheduleSummary(schedule: WeekSchedule): string {
  const [monday] = schedule
  const same = schedule.slice(0, 5).every(
    (d) => d.targetMinutes === monday!.targetMinutes && d.breakMinutes === monday!.breakMinutes,
  )
  return same ? t.schedule.weekdays(describe(monday!)) : t.schedule.mixed
}

export function ScheduleSheet({ schedule, onClose }: { schedule: WeekSchedule; onClose: () => void }) {
  const [draft, setDraft] = useState(schedule)
  const [selected, setSelected] = useState(0)
  const day = draft[selected]!
  const names = weekdayNames()
  const change = (patch: Partial<DaySchedule>) =>
    setDraft((d) => d.map((s, i) => (i === selected ? { ...s, ...patch } : s)))

  return (
    <Sheet title={t.settings.schedule} onClose={onClose}>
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
        <div role="group" aria-label={t.schedule.day} className="grid grid-cols-7 gap-1.5">
          {names.map((name, i) => (
            <Chip key={name} active={i === selected} className="px-0!" aria-label={name} onClick={() => setSelected(i)}>
              {name.slice(0, 1)}
            </Chip>
          ))}
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">{t.schedule.dueOn(names[selected]!)}</p>
          <DurationInput label={t.common.dueHours} value={day.targetMinutes} onChange={(targetMinutes) => change({ targetMinutes })} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">{t.common.lunchBreak}</p>
          <DurationInput label={t.common.lunchBreak} value={day.breakMinutes} maxHours={4} onChange={(breakMinutes) => change({ breakMinutes })} />
        </div>
        <Button tone="soft" onClick={() => setDraft((d) => d.map((s, i) => (i < 5 ? { ...day } : s)))}>
          {t.schedule.applyWeekdays}
        </Button>
        <ul className="rounded-2xl bg-field px-4 py-2 text-sm">
          {draft.map((d, i) => (
            <li key={names[i]} className="flex justify-between gap-3 py-1">
              <span className="font-medium">{names[i]}</span>
              <span className="text-muted">{describe(d)}</span>
            </li>
          ))}
        </ul>
        <p className="px-1 text-sm text-muted">
          {t.schedule.hint}
        </p>
        <Button type="submit">{t.common.save}</Button>
      </form>
    </Sheet>
  )
}
