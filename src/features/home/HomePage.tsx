import {
  Bell, ChevronRight, CircleAlert, CircleCheck, LogIn, LogOut, PencilLine, ShieldCheck,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useToast } from '../../components/Toast'
import { Balance, Button, ConfirmSheet, cx, Sheet } from '../../components/ui'
import { isBackupDue } from '../../data/backup'
import { punchIn, punchOut, punchOutOnly, PunchError, undo, type Change } from '../../data/days-repo'
import { formatBalanceShort, formatCountdown, formatDuration } from '../../domain/balance'
import {
  addMinutes, dateKeyOf, formatLongDay, formatShortDay, instantTime, minutesBetween, timeOf, toInstant,
} from '../../domain/time'
import {
  dayResult, expectedExit, homeState, liveShift, LONG_SHIFT_MINUTES, SHORT_SHIFT_MINUTES,
} from '../../domain/workday'
import { useData } from '../../hooks/useData'
import { routeHref } from '../../hooks/useHashRoute'
import { useNow } from '../../hooks/useNow'
import { DayEditor, type EditorTarget } from '../history/DayEditor'
import { BreakSheet, EarlyExitSheet, ReminderSheet } from './sheets'

type OpenSheet = 'early' | 'break' | 'reminder' | 'forgot' | 'confirm-short' | 'confirm-long' | null

/**
 * Dopo una timbratura il pulsante ignora altri tocchi per questo tempo. Si misura con
 * performance.now(): con l'ora del telefono, correggerla all'indietro lascerebbe il pulsante bloccato.
 */
const COOLDOWN_MS = 1500

export function HomePage() {
  const { days, settings, total } = useData()
  const now = useNow()
  const toast = useToast()
  const [sheet, setSheet] = useState<OpenSheet>(null)
  const [editing, setEditing] = useState<EditorTarget | null>(null)
  const [saving, setSaving] = useState(false)
  const lockedUntil = useRef(0)

  const today = dateKeyOf(now)
  const { kind, day, pending, closedOvernight } = homeState(days, today, now)
  const live = kind === 'running' && day ? liveShift(day, now) : null
  const result = day ? dayResult(day) : null

  const punch = async (action: () => Promise<Change>, message: (change: Change) => string) => {
    if (saving || performance.now() < lockedUntil.current) return
    setSaving(true)
    setSheet(null)
    try {
      const change = await action()
      lockedUntil.current = performance.now() + COOLDOWN_MS
      navigator.vibrate?.(30)
      toast({
        message: message(change),
        durationMs: 10_000,
        action: {
          label: 'Annulla',
          run: async () => {
            lockedUntil.current = 0
            if (!(await undo(change))) {
              toast({ message: 'La giornata è cambiata: modificala dallo Storico.' })
            }
          },
        },
      })
    } catch (error) {
      toast({
        message: error instanceof PunchError ? error.message : 'Timbratura non salvata. Riprova.' })
    } finally {
      setSaving(false)
    }
  }

  const enter = () =>
    punch(punchIn, ({ saved }) => `Ingresso registrato alle ${instantTime(saved.clockIn!)}`)
  const leave = () =>
    punch(punchOut, ({ saved }) =>
      `Uscita alle ${instantTime(saved.clockOut!)} · ${formatBalanceShort(dayResult(saved)!.balance)}`)
  const leaveOnly = () =>
    punch(punchOutOnly, ({ saved }) => `Uscita registrata alle ${instantTime(saved.clockOut!)}`)

  const requestLeave = () => {
    if (!day?.clockIn || performance.now() < lockedUntil.current) return
    const elapsed = minutesBetween(day.clockIn, toInstant(Date.now()))
    if (elapsed < SHORT_SHIFT_MINUTES) setSheet('confirm-short')
    else if (elapsed > LONG_SHIFT_MINUTES) setSheet('confirm-long')
    else void leave()
  }

  const hypotheticalExit = addMinutes(toInstant(now), settings.targetMinutes + settings.breakMinutes)
  const reminder = settings.calendarReminder
  const staleReminder = live && reminder?.date === day?.date && reminder?.exit !== live.exit

  const status = {
    before: { text: 'Non in servizio', dot: 'bg-muted' },
    running: live?.overtimeMinutes
      ? { text: 'In straordinario', dot: 'bg-pos' }
      : { text: 'In servizio', dot: 'bg-primary' },
    complete: { text: 'Giornata completata', dot: 'bg-pos' },
    incomplete: { text: 'Da completare', dot: 'bg-warn' },
  }[kind]

  return (
    <div className="flex min-h-[calc(100dvh-4rem-env(safe-area-inset-bottom)-max(0.75rem,env(safe-area-inset-top)))] flex-col gap-3 pb-3 short:gap-2 short:pb-2">
      <h1 className="sr-only">Home</h1>
      <header className="flex items-start justify-between">
        <div>
          <p className="text-lg font-semibold">{formatLongDay(today)}</p>
          <p className="mt-0.5 flex items-center gap-2 text-sm text-muted">
            <span className={cx('size-2 rounded-full', status.dot)} aria-hidden />
            <span data-testid="status">{status.text}</span>
          </p>
        </div>
        <time className="text-lg font-semibold tabular-nums" aria-label="Ora corrente">{timeOf(now)}</time>
      </header>

      {pending[0] ? (
        <Banner icon={<CircleAlert size={20} aria-hidden />} onClick={() => setEditing({ day: pending[0]! })}>
          {formatShortDay(pending[0].date)}: manca {pending[0].clockIn ? "l'uscita" : "l'ingresso"}
          {pending.length > 1 && ` (e altre ${pending.length - 1} da completare)`}
        </Banner>
      ) : staleReminder ? (
        <Banner icon={<Bell size={20} aria-hidden />} onClick={() => setSheet('reminder')}>
          L'uscita prevista è cambiata: aggiorna il calendario
        </Banner>
      ) : (
        isBackupDue(days, settings.lastBackupAt, now) && (
          <Banner icon={<ShieldCheck size={20} aria-hidden />} href={routeHref('impostazioni')}>
            Metti al sicuro i dati con un backup
          </Banner>
        )
      )}

      <section className="flex flex-1 flex-col items-center justify-center py-2 text-center short:py-0">
        {kind === 'before' && (
          <Hero label="Se entri ora esci alle" time={instantTime(hypotheticalExit)} faded>
            {closedOvernight ? (
              <>Turno di ieri chiuso alle {instantTime(closedOvernight.clockOut!)}</>
            ) : (
              <>{formatDuration(settings.targetMinutes)} di lavoro e {settings.breakMinutes} min di pausa</>
            )}
          </Hero>
        )}
        {live && (
          <Hero label="Uscita prevista" time={instantTime(live.exit)}>
            {live.remainingSeconds > 0 ? (
              <>mancano <strong className="font-semibold text-ink tabular-nums" data-testid="countdown">{formatCountdown(live.remainingSeconds)}</strong></>
            ) : live.overtimeMinutes > 0 ? (
              <strong className="font-semibold text-pos" data-testid="overtime">{formatBalanceShort(live.overtimeMinutes)} di straordinario</strong>
            ) : (
              <strong className="font-semibold text-ink">Puoi uscire</strong>
            )}
          </Hero>
        )}
        {kind === 'complete' && day && result && (
          <Hero label="Uscita effettiva" time={instantTime(day.clockOut!)}>
            {formatDuration(result.worked)} lavorate · <Balance minutes={result.balance} short />
          </Hero>
        )}
        {kind === 'incomplete' && day && (
          <Hero label={day.clockIn ? 'Ingresso' : 'Uscita'} time={instantTime(day.clockIn ?? day.clockOut!)} faded>
            {day.clockIn ? "Manca l'uscita" : "Manca l'ingresso"}: la giornata non conta nel saldo
          </Hero>
        )}
        {live && (
          <div
            role="progressbar"
            aria-label="Avanzamento della giornata"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(live.progress * 100)}
            className="mt-4 h-2.5 w-full short:mt-2.5 overflow-hidden rounded-full bg-primary-soft"
          >
            <div
              className={cx('h-full rounded-full transition-[width] duration-700', live.progress === 1 ? 'bg-pos' : 'bg-primary')}
              style={{ width: `${live.progress * 100}%` }}
            />
          </div>
        )}
      </section>

      <div className="grid justify-items-center gap-1">
        {kind === 'before' && (
          <PunchButton className="bg-in text-white" disabled={saving} onClick={() => void enter()}>
            <LogIn size={24} aria-hidden /> Timbra entrata
          </PunchButton>
        )}
        {kind === 'running' && (
          <PunchButton className="bg-out text-white" disabled={saving} onClick={requestLeave}>
            <LogOut size={24} aria-hidden /> Timbra uscita
          </PunchButton>
        )}
        {kind === 'complete' && (
          <PunchButton className="bg-pos-soft text-pos" disabled>
            <CircleCheck size={24} aria-hidden /> Giornata completata
          </PunchButton>
        )}
        {kind === 'incomplete' && day && (
          <PunchButton className="bg-primary text-primary-ink" onClick={() => setEditing({ day })}>
            <PencilLine size={24} aria-hidden /> Completa giornata
          </PunchButton>
        )}
        {kind === 'before' && (
          <QuietButton onClick={() => setSheet('forgot')}>Hai dimenticato l'ingresso?</QuietButton>
        )}
        {live && live.remainingSeconds > 0 && (
          <QuietButton onClick={() => setSheet('reminder')}>
            <Bell size={16} aria-hidden /> Aggiungi al calendario
          </QuietButton>
        )}
        {((live && live.remainingSeconds === 0) || kind === 'complete') && day && (
          <QuietButton onClick={() => setEditing({ day })}>Modifica giornata</QuietButton>
        )}
      </div>

      <div className="grid grid-cols-3 rounded-3xl bg-card py-3 short:py-1.5">
        <Fact label="Ingresso" value={day?.clockIn ? instantTime(day.clockIn) : '--:--'} />
        {day ? (
          <button type="button" className="press rounded-2xl" onClick={() => setSheet('break')}>
            <Fact label="Pausa" value={<>{day.breakMinutes} min<span className="sr-only">, modifica</span><ChevronRight size={16} className="text-muted" aria-hidden /></>} />
          </button>
        ) : (
          <Fact label="Pausa" value={`${settings.breakMinutes} min`} />
        )}
        {kind === 'complete' && day ? (
          <Fact label="Prevista" value={instantTime(expectedExit(day)!)} />
        ) : (
          <Fact label="Uscita" value={day?.clockOut ? instantTime(day.clockOut) : '--:--'} />
        )}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-3xl bg-card py-3 pr-3 pl-5 short:py-2">
        <div>
          <p className="text-sm text-muted">Banca ore</p>
          <p data-testid="total"><Balance minutes={total} className="text-2xl font-bold" /></p>
        </div>
        {kind !== 'complete' && kind !== 'incomplete' && (
          <Button tone="soft" onClick={() => setSheet('early')}>Esci prima</Button>
        )}
      </div>

      {sheet === 'early' && <EarlyExitSheet day={live ? day : null} today={today} onClose={() => setSheet(null)} />}
      {sheet === 'break' && day && <BreakSheet day={day} onClose={() => setSheet(null)} />}
      {sheet === 'reminder' && live && day && (
        <ReminderSheet date={day.date} exit={live.exit} onClose={() => setSheet(null)} />
      )}
      {sheet === 'forgot' && (
        <Sheet title="Ingresso dimenticato" onClose={() => setSheet(null)}>
          <p className="text-muted">
            Se ricordi l'orario, inserisci l'ingresso. Se stai uscendo, puoi registrare solo l'uscita e
            completare la giornata più tardi.
          </p>
          <div className="mt-6 grid gap-2">
            <Button
              onClick={() => {
                setSheet(null)
                setEditing({ newDate: today })
              }}
            >
              Inserisci l'ingresso
            </Button>
            <Button tone="plain" onClick={() => void leaveOnly()}>Registra solo l'uscita adesso</Button>
          </div>
        </Sheet>
      )}
      {sheet === 'confirm-short' && day?.clockIn && (
        <ConfirmSheet
          title="Timbrare già l'uscita?"
          body={`Hai registrato l'ingresso alle ${instantTime(day.clockIn)}, meno di mezz'ora fa.`}
          confirm="Sì, timbra uscita"
          danger
          onConfirm={() => void leave()}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'confirm-long' && day?.clockIn && (
        <ConfirmSheet
          title="Turno di oltre 12 ore"
          body={`L'ingresso è delle ${instantTime(day.clockIn)}. Se hai dimenticato di timbrare l'uscita, annulla e inserisci l'orario giusto con "Modifica giornata".`}
          confirm="Timbra uscita adesso"
          onConfirm={() => void leave()}
          onClose={() => setSheet(null)}
        />
      )}
      {editing && <DayEditor target={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Hero({ label, time, faded, children }: { label: string; time: string; faded?: boolean; children: ReactNode }) {
  return (
    <>
      <p className="font-medium text-muted">{label}</p>
      <p
        data-testid="hero-time"
        className={cx('text-[clamp(4rem,min(25vw,13dvh),7rem)] leading-[1.05] font-bold tracking-tighter', faded ? 'text-ink' : 'text-primary')}
      >
        {time}
      </p>
      <p className="mt-1 text-muted">{children}</p>
    </>
  )
}

function PunchButton({ className, ...props }: React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'press flex min-h-[4.75rem] w-full short:min-h-16 items-center justify-center gap-3 rounded-[1.75rem] text-xl font-bold tracking-wide uppercase',
        className,
      )}
    />
  )
}

function QuietButton(props: React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      className="press inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary"
    />
  )
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex min-h-12 flex-col items-center justify-center">
      <span className="text-sm text-muted">{label}</span>
      <span className="flex items-center text-lg font-semibold">{value}</span>
    </div>
  )
}

function Banner({
  icon, children, onClick, href,
}: { icon: ReactNode; children: ReactNode; onClick?: () => void; href?: string }) {
  const className =
    'press fade-in flex min-h-12 w-full items-center gap-3 rounded-2xl bg-warn-soft px-4 py-2 text-left text-sm font-semibold text-warn'
  const content = (
    <>
      {icon}
      <span className="flex-1">{children}</span>
      <ChevronRight size={18} aria-hidden />
    </>
  )
  return href ? (
    <a href={href} className={className}>{content}</a>
  ) : (
    <button type="button" onClick={onClick} className={className}>{content}</button>
  )
}
