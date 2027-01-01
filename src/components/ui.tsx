import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { formatBalance, formatBalanceShort } from '../domain/balance'
import { t } from '../i18n'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

/** Chi è in credito si vede in verde; il debito resta in inchiostro, con il suo segno. */
export const toneOf = (minutes: number) =>
  minutes > 0 ? 'text-pos' : minutes < 0 ? 'text-ink' : 'text-muted'

/** Il segno rende il saldo leggibile anche senza colore. */
export function Balance({
  minutes, short, plain, className,
}: { minutes: number; short?: boolean; plain?: boolean; className?: string }) {
  return (
    <span className={cx('whitespace-nowrap font-semibold', !plain && toneOf(minutes), className)}>
      {(short ? formatBalanceShort : formatBalance)(minutes)}
    </span>
  )
}

const BUTTON = {
  primary: 'key bg-primary text-primary-ink',
  soft: 'key bg-card text-ink',
  card: 'key bg-card text-ink',
  plain: 'key bg-card text-ink',
  danger: 'key bg-card text-neg',
  ghost: 'press text-primary underline underline-offset-4',
}

export function Button({
  tone = 'primary', className, ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof BUTTON }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex min-h-12 items-center justify-center gap-2 px-5 font-semibold',
        BUTTON[tone],
        className,
      )}
    />
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('label bg-card', className)}>{children}</div>
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="mb-2 text-lg font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  )
}

/** Pannello dal basso basato su <dialog>: fuoco, Esc e sfondo sono gestiti dal browser. */
export function Sheet({
  title, unsaved, onClose, children,
}: { title: string; /** Ci sono modifiche da non perdere. */ unsaved?: boolean; onClose: () => void; children: ReactNode }) {
  const [leaving, setLeaving] = useState(false)
  const leave = () => (unsaved ? setLeaving(true) : onClose())
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    // Il browser metterebbe a fuoco la X, che su iPhone apparirebbe cerchiata senza motivo.
    heading.current?.focus({ preventScroll: true })
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        leave()
      }}
      onClick={(e) => e.target === e.currentTarget && leave()}
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 ref={heading} id={titleId} tabIndex={-1} className="text-xl font-bold tracking-tight outline-none">{title}</h2>
          <button
            type="button"
            onClick={leave}
            aria-label={t.common.close}
            className="key -mr-1 grid size-11 shrink-0 place-items-center bg-card text-ink"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
      {leaving && (
        <ConfirmSheet
          title={t.common.discardTitle}
          body={t.common.discardBody}
          confirm={t.common.discard}
          dismiss={t.common.keepEditing}
          danger
          onConfirm={onClose}
          onClose={() => setLeaving(false)}
        />
      )}
    </dialog>
  )
}

export function ConfirmSheet({
  title, body, confirm, dismiss = t.common.cancel, danger, onConfirm, onClose,
}: {
  title: string
  body: string
  confirm: string
  dismiss?: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="text-muted">{body}</p>
      <div className="mt-6 grid gap-2">
        <Button tone={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirm}</Button>
        <Button tone="plain" onClick={onClose}>{dismiss}</Button>
      </div>
    </Sheet>
  )
}

export function Segmented<T extends string>({
  label, options, value, onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="seg flex rounded-2xl bg-field p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-11 flex-1 rounded-xl px-1 text-sm font-semibold whitespace-nowrap',
            o.value === value ? 'bg-selected text-ink shadow-[0_0_0_1px_var(--axis)]' : 'text-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...props}
      className={cx(
        'key min-h-12 px-2 text-[0.95rem] font-semibold',
        active ? 'bg-primary-soft text-pos [--rim:var(--primary-deep)]' : 'bg-card text-ink',
        className,
      )}
    />
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium text-muted">
        {label}
        {hint && <span className="font-semibold text-primary">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

/** Ore e minuti in due campi numerici. */
export function DurationInput({
  label, value, onChange, maxHours = 16,
}: { label: string; value: number; onChange: (minutes: number) => void; maxHours?: number }) {
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  const read = (text: string, max: number) => Math.min(max, Number(text.replace(/\D/g, '')) || 0)
  const change = (h: number, m: number) => onChange(Math.min(maxHours * 60, h * 60 + m))
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      {([
        ['h', t.common.hoursField, hours, (v: string) => change(read(v, maxHours), minutes)],
        ['min', t.common.minutesField, minutes, (v: string) => change(hours, read(v, 59))],
      ] as const).map(([unit, name, current, set]) => (
        <div key={unit} className="relative">
          <input
            className="field pr-12"
            inputMode="numeric"
            aria-label={`${label}, ${name}`}
            value={String(current)}
            onFocus={(e) => e.target.select()}
            onChange={(e) => set(e.target.value)}
          />
          <span className="pointer-events-none absolute inset-y-0 right-4 grid place-items-center text-sm text-muted">
            {unit}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Scelte rapide più "Altro", che apre l'inserimento libero. */
export function DurationPicker({
  label, value, presets, format, custom, onCustom, onChange, maxHours,
}: {
  label: string
  value: number
  presets: number[]
  format: (minutes: number) => string
  custom: boolean
  onCustom: (custom: boolean) => void
  onChange: (minutes: number) => void
  maxHours?: number
}) {
  return (
    <div>
      <div role="group" aria-label={label} className="flex gap-2">
        {presets.map((p) => (
          <Chip
            key={p}
            className="flex-1"
            active={!custom && value === p}
            onClick={() => {
              onCustom(false)
              onChange(p)
            }}
          >
            {format(p)}
          </Chip>
        ))}
        <Chip className="flex-[1.3]" active={custom} onClick={() => onCustom(true)}>{t.common.other}</Chip>
      </div>
      {custom && (
        <div className="mt-2">
          <DurationInput label={label} value={value} onChange={onChange} maxHours={maxHours} />
        </div>
      )}
    </div>
  )
}

export { cx }
