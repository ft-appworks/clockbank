import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, monthNames, monthOf, type DateKey, type MonthKey } from '../domain/time'
import type { WorkDay } from '../domain/workday'
import { t } from '../i18n'

/**
 * Ultimo mese raggiungibile: quello corrente più `ahead`, o oltre se ci sono assenze programmate.
 * Le Statistiche guardano avanti di un anno, così si possono segnare le ferie future.
 */
export function lastMonth(days: WorkDay[], today: DateKey, ahead = 0): MonthKey {
  return days.reduce((last, d) => (monthOf(d.date) > last ? monthOf(d.date) : last), addMonths(monthOf(today), ahead))
}

export function availableYears(days: WorkDay[], today: DateKey, last: MonthKey): number[] {
  const years = [...days.map((d) => d.date), today, last].map((d) => Number(d.slice(0, 4)))
  const first = Math.min(...years)
  return Array.from({ length: Math.max(...years) - first + 1 }, (_, i) => first + i).reverse()
}

/** Filtro per mese e anno, con frecce per spostarsi. `yearOnly` nasconde il mese. */
export function MonthNav({
  month, years, last, yearOnly, onChange,
}: {
  month: MonthKey
  years: number[]
  last: MonthKey
  yearOnly?: boolean
  onChange: (month: MonthKey) => void
}) {
  const [year, number] = month.split('-') as [string, string]
  const step = yearOnly ? 12 : 1
  const previous = addMonths(month, -step)
  const next = addMonths(month, step)
  const inRange = (m: MonthKey) => years.includes(Number(m.slice(0, 4)))
  const nextDisabled = !inRange(next) || (!yearOnly && next > last)
  const arrow = 'key press grid size-12 shrink-0 place-items-center rounded-2xl bg-card text-ink disabled:opacity-35 ticket:size-11'
  const select = 'min-h-12 w-full appearance-none rounded-2xl bg-card px-1 text-center font-semibold text-ink ticket:min-h-11 ticket:border ticket:border-(--field-line)'
  return (
    <div className="flex gap-2">
      <button type="button" className={arrow} disabled={!inRange(previous)} onClick={() => onChange(previous)} aria-label={yearOnly ? t.month.previousYear : t.month.previousMonth}>
        <ChevronLeft size={20} aria-hidden />
      </button>
      {!yearOnly && (
        <select aria-label={t.month.month} className={select} value={number} onChange={(e) => onChange(`${year}-${e.target.value}`)}>
          {monthNames().map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>
          ))}
        </select>
      )}
      <select aria-label={t.month.year} className={select} value={year} onChange={(e) => onChange(`${e.target.value}-${number}`)}>
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
      <button type="button" className={arrow} disabled={nextDisabled} onClick={() => onChange(next)} aria-label={yearOnly ? t.month.nextYear : t.month.nextMonth}>
        <ChevronRight size={20} aria-hidden />
      </button>
    </div>
  )
}
