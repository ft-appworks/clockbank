import { useState } from 'react'
import { Button, Field, Sheet } from '../../components/ui'
import { updateSettings } from '../../data/settings-repo'
import type { MonthDay } from '../../domain/holidays'
import { monthNames } from '../../domain/time'
import { t } from '../../i18n'

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const pad = (n: number) => String(n).padStart(2, '0')

export function PatronSheet({ value, onClose }: { value: MonthDay | null; onClose: () => void }) {
  const [month, setMonth] = useState(value ? Number(value.slice(0, 2)) : 6)
  const [day, setDay] = useState(value ? Number(value.slice(3)) : 24)
  const last = DAYS_IN_MONTH[month - 1]!
  const save = async (patronSaint: MonthDay | null) => {
    await updateSettings({ patronSaint })
    onClose()
  }
  return (
    <Sheet title={t.settings.patron} onClose={onClose}>
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <Field label={t.patron.day}>
          <select className="field" value={Math.min(day, last)} onChange={(e) => setDay(Number(e.target.value))}>
            {Array.from({ length: last }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </Field>
        <Field label={t.patron.month}>
          <select className="field" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {monthNames().map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
          </select>
        </Field>
      </div>
      <p className="mt-3 px-1 text-sm text-muted">
        {t.patron.hint}
      </p>
      <div className="mt-5 grid gap-2">
        <Button onClick={() => void save(`${pad(month)}-${pad(Math.min(day, last))}`)}>{t.common.save}</Button>
        {value && <Button tone="plain" onClick={() => void save(null)}>{t.patron.remove}</Button>}
      </div>
    </Sheet>
  )
}
