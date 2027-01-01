import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Balance } from '../../components/ui'
import { formatBalance, formatBalanceShort } from '../../domain/balance'
import type { TrendPoint } from '../../domain/stats'
import { t } from '../../i18n'
import { daysBetween, formatDayMonth, formatShortDay } from '../../domain/time'

const HEIGHT = 200
const PAD = { top: 26, right: 14, bottom: 26, left: 44 }

/** Passi "tondi" per un asse in minuti: 15 min, 30 min, 1h, 2h, 5h, 10h… */
const STEPS = [15, 30, 60, 120, 300, 600, 1200, 3000, 6000, 12000]

function ticks(min: number, max: number): number[] {
  const step = STEPS.find((s) => (max - min) / s <= 4) ?? 30000
  const start = Math.floor(min / step) * step
  const end = Math.max(Math.ceil(max / step) * step, start + step)
  return Array.from({ length: Math.round((end - start) / step) + 1 }, (_, i) => start + i * step)
}

const tickLabel = (m: number) => {
  const sign = m > 0 ? '+' : m < 0 ? '-' : ''
  const abs = Math.abs(m)
  return abs === 0 ? '0' : abs % 60 === 0 ? `${sign}${abs / 60}h` : abs < 60 ? `${sign}${abs}m` : `${sign}${Math.floor(abs / 60)}h${abs % 60}`
}

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(340)
  const [active, setActive] = useState<number | null>(null)
  const [tableOpen, setTableOpen] = useState(false)

  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => setActive(null), [points])

  const first = points[0]!
  const last = points.at(-1)!
  const values = points.map((p) => p.balance)
  const scale = ticks(Math.min(0, ...values), Math.max(0, ...values))
  const [low, high] = [scale[0]!, scale.at(-1)!]
  const span = Math.max(1, daysBetween(first.date, last.date))
  const innerW = width - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const x = (p: TrendPoint) =>
    PAD.left + (points.length === 1 ? innerW : (daysBetween(first.date, p.date) / span) * innerW)
  const y = (v: number) => PAD.top + (1 - (v - low) / (high - low)) * innerH

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.balance).toFixed(1)}`).join('')
  const area = `${line}L${x(last).toFixed(1)} ${y(0).toFixed(1)}L${x(first).toFixed(1)} ${y(0).toFixed(1)}Z`

  const pick = (event: PointerEvent) => {
    const left = event.clientX - box.current!.getBoundingClientRect().left
    let best = 0
    points.forEach((p, i) => {
      if (Math.abs(x(p) - left) < Math.abs(x(points[best]!) - left)) best = i
    })
    setActive(best)
  }
  const onKey = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!move) return
    event.preventDefault()
    setActive((a) => Math.min(points.length - 1, Math.max(0, (a ?? points.length - 1) + (a === null ? 0 : move))))
  }

  const shown = active === null ? null : points[active]
  const endLabelY = y(last.balance) - 12

  return (
    <div ref={box} className="relative">
      <svg
        width="100%"
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        tabIndex={0}
        aria-label={t.stats.trendLabel(formatDayMonth(first.date), formatDayMonth(last.date), formatBalance(first.balance), formatBalance(last.balance))}
        className="block touch-pan-y rounded-xl"
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        {scale.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? 'var(--axis)' : 'var(--line)'} />
            <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" fontSize="12" fill="var(--muted)" className="tabular-nums">{tickLabel(tick)}</text>
          </g>
        ))}
        <path d={area} fill="var(--primary)" opacity="0.08" />
        <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {shown && (
          <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--axis)" />
        )}
        <circle cx={x(shown ?? last)} cy={y((shown ?? last).balance)} r="5" fill="var(--primary)" stroke="var(--card)" strokeWidth="2" />
        {!shown && (
          <text x={width - PAD.right} y={endLabelY} textAnchor="end" fontSize="13" fontWeight="600" fill="var(--ink)">
            {formatBalanceShort(last.balance)}
          </text>
        )}
        <text x={PAD.left} y={HEIGHT - 6} fontSize="12" fill="var(--muted)">{points.length > 1 && formatDayMonth(first.date)}</text>
        <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end" fontSize="12" fill="var(--muted)">{formatDayMonth(last.date)}</text>
      </svg>
      {shown && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 rounded-xl bg-ink px-3 py-1.5 text-sm whitespace-nowrap text-bg shadow-lg"
          style={{ left: Math.min(Math.max(0, x(shown) - 70), Math.max(0, width - 150)) }}
        >
          <strong>{formatBalance(shown.balance)}</strong>
          <span className="block text-xs opacity-80">
            {formatShortDay(shown.date)}{shown.change !== null && ` · ${formatBalanceShort(shown.change)}`}
          </span>
        </div>
      )}
      <details className="mt-2" onToggle={(e) => setTableOpen(e.currentTarget.open)}>
        <summary className="flex min-h-11 items-center text-sm font-semibold text-primary">{t.stats.asTable}</summary>
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-muted">
                <th className="py-1.5 text-left font-medium">{t.stats.tableDay}</th>
                <th className="text-right font-medium">{t.stats.tableChange}</th>
                <th className="text-right font-medium">{t.stats.tableBalance}</th>
              </tr>
            </thead>
            <tbody>
              {/* Da chiusa non si disegna: con anni di dati rallenterebbe il dito sul grafico. */}
              {tableOpen && [...points].reverse().map((p) => (
                <tr key={p.date} className="border-t border-line">
                  <td className="py-1.5">{formatShortDay(p.date)}</td>
                  <td className="text-right">{p.change === null ? t.stats.start : <Balance minutes={p.change} short />}</td>
                  <td className="text-right"><Balance minutes={p.balance} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
