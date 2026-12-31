import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, MONTH_NAMES, type DateKey, type MonthKey } from '../domain/time'
import type { WorkDay } from '../domain/workday'

/** Ultimo mese raggiungibile: quello corrente, o oltre se ci sono assenze programmate. */
export function lastMonth(days: WorkDay[], today: DateKey): MonthKey {
  return days.reduce((last, d) => (d.date > last ? d.date : last), today).slice(0, 7)
}

export function availableYears(days: WorkDay[], today: DateKey): number[] {
  const years = days.map((d) => Number(d.date.slice(0, 4))).concat(Number(today.slice(0, 4)))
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
  const arrow = 'press grid size-12 shrink-0 place-items-center rounded-2xl bg-card text-ink disabled:opacity-35'
  const select = 'min-h-12 w-full appearance-none rounded-2xl bg-card px-3 text-center font-semibold text-ink'
  return (
    <div className="flex gap-2">
      <button type="button" className={arrow} disabled={!inRange(previous)} onClick={() => onChange(previous)} aria-label={yearOnly ? 'Anno precedente' : 'Mese precedente'}>
        <ChevronLeft size={20} aria-hidden />
      </button>
      {!yearOnly && (
        <select aria-label="Mese" className={select} value={number} onChange={(e) => onChange(`${year}-${e.target.value}`)}>
          {MONTH_NAMES.map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>
          ))}
        </select>
      )}
      <select aria-label="Anno" className={select} value={year} onChange={(e) => onChange(`${e.target.value}-${number}`)}>
        {years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
      <button type="button" className={arrow} disabled={nextDisabled} onClick={() => onChange(next)} aria-label={yearOnly ? 'Anno successivo' : 'Mese successivo'}>
        <ChevronRight size={20} aria-hidden />
      </button>
    </div>
  )
}
