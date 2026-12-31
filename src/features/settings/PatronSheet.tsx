import { useState } from 'react'
import { Button, Field, Sheet } from '../../components/ui'
import { updateSettings } from '../../data/settings-repo'
import type { MonthDay } from '../../domain/holidays'
import { MONTH_NAMES } from '../../domain/time'

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const pad = (n: number) => String(n).padStart(2, '0')

export function formatMonthDay(value: MonthDay): string {
  const [month, day] = value.split('-').map(Number) as [number, number]
  return `${day} ${MONTH_NAMES[month - 1]!.toLowerCase()}`
}

export function PatronSheet({ value, onClose }: { value: MonthDay | null; onClose: () => void }) {
  const [month, setMonth] = useState(value ? Number(value.slice(0, 2)) : 6)
  const [day, setDay] = useState(value ? Number(value.slice(3)) : 24)
  const last = DAYS_IN_MONTH[month - 1]!
  const save = async (patronSaint: MonthDay | null) => {
    await updateSettings({ patronSaint })
    onClose()
  }
  return (
    <Sheet title="Santo patrono" onClose={onClose}>
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <Field label="Giorno">
          <select className="field" value={Math.min(day, last)} onChange={(e) => setDay(Number(e.target.value))}>
            {Array.from({ length: last }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </Field>
        <Field label="Mese">
          <select className="field" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTH_NAMES.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
          </select>
        </Field>
      </div>
      <p className="mt-3 px-1 text-sm text-muted">
        Quel giorno verrà trattato come gli altri festivi: nessuna ora dovuta e, se lavori, tutto straordinario.
      </p>
      <div className="mt-5 grid gap-2">
        <Button onClick={() => void save(`${pad(month)}-${pad(Math.min(day, last))}`)}>Salva</Button>
        {value && <Button tone="plain" onClick={() => void save(null)}>Togli il patrono</Button>}
      </div>
    </Sheet>
  )
}
