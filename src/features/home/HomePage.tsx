import {
  Bell, ChevronRight, CircleAlert, CircleCheck, LogIn, LogOut, PencilLine, ShieldCheck, Undo2,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { HeroPanel } from '../../components/Sky'
import { useToast } from '../../components/Toast'
import { Balance, Button, ConfirmSheet, cx, Sheet } from '../../components/ui'
import { isBackupDue } from '../../data/backup'
import {
  patchDay, punchIn, punchOut, punchOutOnly, PunchError, undo, type Change,
} from '../../data/days-repo'
import { formatBalanceShort, formatCountdown, formatDuration } from '../../domain/balance'
import { holidayName } from '../../domain/holidays'
import { dayDefaults } from '../../domain/schedule'
import {
  addMinutes, dateKeyOf, formatLongDay, formatShortDay, formatWeekday, instantTime, minutesBetween, timeOf, toInstant,
} from '../../domain/time'
import {
  ABSENCES, dayResult, dueMinutes, expectedExit, homeState, liveShift,
  LONG_SHIFT_MINUTES, SHORT_SHIFT_MINUTES, type WorkDay,
} from '../../domain/workday'
import { useData } from '../../hooks/useData'
import { routeHref } from '../../hooks/useHashRoute'
import { useNow } from '../../hooks/useNow'
import { AbsenceSheet } from '../history/AbsenceSheet'
import { DayEditor, type EditorTarget } from '../history/DayEditor'
import { BreakSheet, EarlyExitSheet, ReminderSheet } from './sheets'

type OpenSheet =
  | 'early' | 'break' | 'reminder' | 'forgot' | 'absence'
  | 'confirm-short' | 'confirm-long' | 'confirm-absence' | null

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
  /** Valori di oggi: quelli già registrati, oppure quelli previsti dall'orario settimanale. */
  const plan = day ?? dayDefaults(today, settings)
  const due = dueMinutes(plan)
  const holiday = holidayName(today, settings.patronSaint)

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

  const enter = (replaceAbsence = false) =>
    punch(() => punchIn(Date.now(), { replaceAbsence }), ({ saved }) => `Ingresso registrato alle ${instantTime(saved.clockIn!)}`)
  const leave = () =>
    punch(() => punchOut(), ({ saved }) =>
      `Uscita alle ${instantTime(saved.clockOut!)} · ${formatBalanceShort(dayResult(saved)!.balance)}`)
  const leaveOnly = () =>
    punch(() => punchOutOnly(), ({ saved }) => `Uscita registrata alle ${instantTime(saved.clockOut!)}`)

  const requestLeave = () => {
    if (!day?.clockIn || performance.now() < lockedUntil.current) return
    const elapsed = minutesBetween(day.clockIn, toInstant(Date.now()))
    if (elapsed < SHORT_SHIFT_MINUTES) setSheet('confirm-short')
    else if (elapsed > LONG_SHIFT_MINUTES) setSheet('confirm-long')
    else void leave()
  }

  const hypotheticalExit = addMinutes(toInstant(now), due + plan.breakMinutes)
  const reminder = settings.calendarReminder
  const staleReminder = live && reminder?.date === day?.date && reminder?.exit !== live.exit

  const status = {
    before: { text: 'Non in servizio', dot: 'bg-muted' },
    running: live?.overtimeMinutes
      ? { text: 'In straordinario', dot: 'bg-pos' }
      : { text: 'In servizio', dot: 'bg-primary' },
    complete: { text: 'Giornata completata', dot: 'bg-pos' },
    incomplete: { text: 'Da completare', dot: 'bg-warn' },
    absent: { text: 'Assenza', dot: 'bg-absence' },
  }[kind]
  const sky = settings.background === 'sky'

  return (
    <div className="flex min-h-[calc(100dvh-4rem-env(safe-area-inset-bottom)-max(0.75rem,env(safe-area-inset-top)))] flex-col gap-3 pb-3 short:gap-2 short:pb-2">
      <h1 className="sr-only">Home</h1>
      <HeroPanel now={now} sky={sky} sun={sunPosition(kind, due, live?.progress)}>
        {(arc) => (
          <>
            <header className="flex items-start justify-between text-(--hero-ink)">
              <div>
                <p className="text-lg font-semibold">{formatLongDay(today)}</p>
                <p className="mt-0.5 flex items-center gap-2 text-sm text-(--hero-soft)">
                  <span className={cx('size-2 rounded-full', sky ? 'bg-current' : status.dot)} aria-hidden />
                  <span data-testid="status">{status.text}</span>
                </p>
              </div>
              <time className="text-lg font-semibold tabular-nums" aria-label="Ora corrente">{timeOf(now)}</time>
            </header>

            {pending[0] ? (
              <Banner icon={<CircleAlert size={20} aria-hidden />} onClick={() => setEditing({ day: pending[0]! })}>
                {formatShortDay(pending[0].date)}: {missingText(pending[0])}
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

            {arc}
            <section className={cx('flex flex-col items-center justify-center text-center', arc ? 'short:py-0' : 'flex-1 py-2 short:py-0')}>
              {kind === 'before' && due > 0 && (
                <Hero label="Se entri ora esci alle" value={instantTime(hypotheticalExit)} quiet>
                  {closedOvernight ? (
                    <>Turno di ieri chiuso alle {instantTime(closedOvernight.clockOut!)}</>
                  ) : (
                    <>
                      {formatDuration(due)} di lavoro
                      {day?.absence?.minutes
                        ? `, ${formatDuration(day.absence.minutes)} di ${ABSENCES[day.absence.kind].label.toLowerCase()}`
                        : ` e ${plan.breakMinutes} min di pausa`}
                    </>
                  )}
                </Hero>
              )}
              {kind === 'before' && due === 0 && (
                <Hero label={holiday ? 'Oggi è festa' : formatWeekday(today)} value={holiday ?? 'Libero'} word quiet>
                  {closedOvernight ? (
                    <>Turno di ieri chiuso alle {instantTime(closedOvernight.clockOut!)}</>
                  ) : (
                    'Se lavori, è tutto straordinario'
                  )}
                </Hero>
              )}
              {live && due > 0 && (
                <Hero label={live.earlyMark === null ? 'Uscita prevista' : 'Uscita anticipata'} value={instantTime(live.exit)}>
                  {live.remainingSeconds > 0 ? (
                    <>mancano <strong className="font-semibold text-(--hero-ink) tabular-nums" data-testid="countdown">{formatCountdown(live.remainingSeconds)}</strong></>
                  ) : live.overtimeMinutes > 0 ? (
                    <strong className="font-semibold text-(--hero-pos)" data-testid="overtime">{formatBalanceShort(live.overtimeMinutes)} di straordinario</strong>
                  ) : (
                    <strong className="font-semibold text-(--hero-ink)">Puoi uscire</strong>
                  )}
                  {live.earlyMark !== null && live.overtimeMinutes === 0 && (
                    // Sui telefoni piccoli l'orario ordinario resta nel pulsante "Torna alle …".
                    <span className="short:hidden"> · ordinaria {instantTime(live.ordinary)}</span>
                  )}
                </Hero>
              )}
              {live && due === 0 && (
                <Hero label="Straordinario di oggi" value={formatBalanceShort(live.overtimeMinutes)} word>
                  Nessuna ora dovuta{plan.breakMinutes > 0 && `, pausa di ${plan.breakMinutes} min esclusa`}
                </Hero>
              )}
              {kind === 'complete' && day && result && (
                <Hero label="Uscita effettiva" value={instantTime(day.clockOut!)}>
                  {formatDuration(result.worked)} lavorate · <Balance minutes={result.balance} short plain={sky} />
                </Hero>
              )}
              {kind === 'incomplete' && day && (
                <Hero label={day.clockIn ? 'Ingresso' : 'Uscita'} value={instantTime(day.clockIn ?? day.clockOut!)} quiet>
                  {day.clockIn ? "Manca l'uscita" : "Manca l'ingresso"}: la giornata non conta nel saldo
                </Hero>
              )}
              {kind === 'absent' && day?.absence && result && (
                <Hero label="Oggi" value={ABSENCES[day.absence.kind].label} word>
                  {result.balance < 0
                    ? `${formatDuration(result.balance)} scalate dalla banca ore`
                    : 'Il saldo della banca ore non cambia'}
                </Hero>
              )}
              {live && due > 0 && (
                <div
                  role="progressbar"
                  aria-label="Avanzamento della giornata"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.floor(live.progress * 100)}
                  className="relative mt-4 h-2.5 w-full rounded-full bg-(--hero-track) short:mt-2.5"
                >
                  <div
                    className={cx('h-full rounded-full transition-[width] duration-700', !sky && live.progress === 1 ? 'bg-pos' : 'bg-(--hero-fill)')}
                    style={{ width: `${live.progress * 100}%` }}
                  />
                  {live.earlyMark !== null && (
                    <span
                      className="absolute -top-1 h-4.5 w-1 -translate-x-1/2 rounded-full bg-(--hero-ink) ring-2 ring-(--hero-track)"
                      style={{ left: `${live.earlyMark * 100}%` }}
                    />
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </HeroPanel>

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
        {kind === 'absent' && day?.absence && (
          <PunchButton
            className="bg-primary-soft text-primary"
            disabled={saving}
            onClick={() => (day.absence!.kind === 'festivita' ? void enter() : setSheet('confirm-absence'))}
          >
            <LogIn size={24} aria-hidden /> Timbra entrata
          </PunchButton>
        )}
        <div className="flex flex-wrap justify-center">
          {kind === 'before' && (
            <>
              <QuietButton onClick={() => setSheet('forgot')}>Ingresso dimenticato?</QuietButton>
              {!day && due > 0 && <QuietButton onClick={() => setSheet('absence')}>Segna assenza</QuietButton>}
            </>
          )}
          {live && due > 0 && live.remainingSeconds > 0 && (
            <QuietButton onClick={() => setSheet('reminder')}>
              <Bell size={16} aria-hidden /> {live.earlyMark === null ? 'Aggiungi al calendario' : 'Calendario'}
            </QuietButton>
          )}
          {live && live.earlyMark !== null && live.overtimeMinutes === 0 && day && (
            <QuietButton onClick={() => void patchDay(day.date, { plannedEarlyMinutes: null })}>
              <Undo2 size={16} aria-hidden /> Torna alle {instantTime(live.ordinary)}
            </QuietButton>
          )}
          {((live && (live.remainingSeconds === 0 || due === 0)) || kind === 'complete' || kind === 'absent') && day && (
            <QuietButton onClick={() => setEditing({ day })}>Modifica giornata</QuietButton>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 rounded-3xl bg-card py-3 short:py-1.5">
        <Fact label="Ingresso" value={day?.clockIn ? instantTime(day.clockIn) : '--:--'} />
        {day && kind !== 'absent' ? (
          <button type="button" className="press rounded-2xl" onClick={() => setSheet('break')}>
            <Fact label="Pausa" value={<>{day.breakMinutes} min<span className="sr-only">, modifica</span><ChevronRight size={16} className="text-muted" aria-hidden /></>} />
          </button>
        ) : (
          <Fact label="Pausa" value={kind === 'absent' ? '-' : `${plan.breakMinutes} min`} />
        )}
        {kind === 'complete' && day && due > 0 ? (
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
        {(kind === 'before' || kind === 'running') && due > 0 && (
          <Button tone="soft" onClick={() => setSheet('early')}>Esci prima</Button>
        )}
      </div>

      {sheet === 'early' && <EarlyExitSheet day={live ? day : null} plan={plan} today={today} onClose={() => setSheet(null)} />}
      {sheet === 'break' && day && <BreakSheet day={day} onClose={() => setSheet(null)} />}
      {sheet === 'reminder' && live && day && (
        <ReminderSheet date={day.date} exit={live.exit} onClose={() => setSheet(null)} />
      )}
      {sheet === 'absence' && <AbsenceSheet from={today} onClose={() => setSheet(null)} />}
      {sheet === 'confirm-absence' && day?.absence && (
        <ConfirmSheet
          title={`Oggi è segnato come ${ABSENCES[day.absence.kind].label.toLowerCase()}`}
          body="Se timbri, l'assenza viene tolta e diventa una normale giornata di lavoro."
          confirm="Timbra entrata"
          onConfirm={() => void enter(true)}
          onClose={() => setSheet(null)}
        />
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

/** Il sole segue il turno; senza ore da fare mostra la posizione reale nel cielo. */
function sunPosition(kind: string, due: number, progress = 0): number | null {
  if (due === 0 || kind === 'absent' || kind === 'incomplete') return null
  return kind === 'complete' ? 1 : progress
}

function missingText({ clockIn, clockOut }: WorkDay): string {
  if (!clockIn && !clockOut) return 'mancano gli orari'
  return clockIn ? "manca l'uscita" : "manca l'ingresso"
}

function Hero({
  label, value, word, quiet, children,
}: { label: string; value: string; word?: boolean; quiet?: boolean; children: ReactNode }) {
  return (
    <>
      <p className="font-medium text-(--hero-soft)">{label}</p>
      <p
        data-testid="hero-time"
        className={cx(
          'font-bold',
          word
            ? 'py-2 text-[clamp(2.25rem,min(13vw,7.5dvh),4rem)] leading-tight tracking-tight text-balance short:py-0.5 short:text-[min(9vw,5.2dvh)]'
            : 'text-[clamp(4rem,min(25vw,13dvh),7rem)] leading-[1.05] tracking-tighter',
          quiet ? 'text-(--hero-ink)' : 'text-(--hero-time)',
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-(--hero-soft)">{children}</p>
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
      className="press inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-primary"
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
