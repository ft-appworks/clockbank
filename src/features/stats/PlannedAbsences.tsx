import { ChevronRight, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../../components/Toast'
import { Button, Card, Sheet } from '../../components/ui'
import { deleteDays, undoAll } from '../../data/days-repo'
import { formatDuration } from '../../domain/balance'
import type { AbsencePeriod } from '../../domain/stats'
import { formatDayMonth, formatShortDay } from '../../domain/time'
import { absenceLabel } from '../../domain/workday'
import { t } from '../../i18n'

const rangeText = ({ dates }: AbsencePeriod) =>
  dates.length === 1
    ? formatShortDay(dates[0]!)
    : `${formatDayMonth(dates[0]!)} - ${formatDayMonth(dates.at(-1)!)}`

const detailText = ({ absence, dates }: AbsencePeriod) =>
  absence.minutes === null
    ? t.common.days(dates.length)
    : `${t.common.days(dates.length)}, ${formatDuration(absence.minutes)}`

/** Periodi di assenza futuri: toccandone uno si può eliminare tutto insieme. */
export function PlannedAbsences({ periods }: { periods: AbsencePeriod[] }) {
  const toast = useToast()
  const [selected, setSelected] = useState<AbsencePeriod | null>(null)

  const remove = async ({ dates }: AbsencePeriod) => {
    setSelected(null)
    const changes = await deleteDays(dates)
    toast({
      message: t.stats.periodRemoved(changes.length),
      durationMs: 10_000,
      action: { label: t.common.cancel, run: () => void undoAll(changes) },
    })
  }

  return (
    <>
      <Card className="divide-y divide-line overflow-hidden">
        {periods.map((period) => (
          <button
            key={period.dates[0]}
            type="button"
            data-testid="period"
            onClick={() => setSelected(period)}
            className="press flex w-full items-center gap-3 px-5 py-3.5 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{rangeText(period)}</span>
                <span className="text-sm font-semibold text-absence">{absenceLabel(period.absence.kind)}</span>
              </span>
              <span className="mt-0.5 line-clamp-1 text-sm text-muted">
                {detailText(period)}{period.note && ` · ${period.note}`}
              </span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
          </button>
        ))}
      </Card>
      {selected && (
        <Sheet title={absenceLabel(selected.absence.kind)} onClose={() => setSelected(null)}>
          <p className="text-lg font-semibold">{rangeText(selected)}</p>
          <p className="mt-0.5 text-muted">{detailText(selected)}</p>
          {selected.note && <p className="mt-3 break-words">{selected.note}</p>}
          <Button tone="danger" className="mt-6 w-full" onClick={() => void remove(selected)}>
            <Trash2 size={18} aria-hidden /> {t.stats.removePeriod(selected.dates.length)}
          </Button>
        </Sheet>
      )}
    </>
  )
}
