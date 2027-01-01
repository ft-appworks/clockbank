import {
  Bell, ChevronRight, CircleAlert, CircleCheck, LogIn, LogOut, PencilLine, RefreshCw, ShieldCheck, Undo2,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { HeroPanel } from '../../components/Sky'
import { useToast } from '../../components/Toast'
import { useUpdate } from '../../components/UpdatePrompt'
import { Balance, Button, ConfirmSheet, cx, Sheet } from '../../components/ui'
import { isBackupDue } from '../../data/backup'
import {
  patchDay, punchIn, punchOut, punchOutOnly, PunchError, undo, type Change,
} from '../../data/days-repo'
import { formatBalanceShort, formatCountdown, formatDuration } from '../../domain/balance'
import { holidayName } from '../../domain/holidays'
import { dayDefaults } from '../../domain/schedule'
import {
  addMinutes, dateKeyOf, formatLongDay, formatShortDay, instantTime, minutesBetween, timeOf, toInstant,
} from '../../domain/time'
import {
  absenceLabel, dayResult, dueMinutes, expectedExit, homeState, liveShift,
  LONG_SHIFT_MINUTES, SHORT_SHIFT_MINUTES, type WorkDay,
} from '../../domain/workday'
import { t } from '../../i18n'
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
  const update = useUpdate()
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
          label: t.common.cancel,
          run: async () => {
            lockedUntil.current = 0
            if (!(await undo(change))) {
              toast({ message: t.home.changed })
            }
          },
        },
      })
    } catch (error) {
      toast({
        message: error instanceof PunchError ? error.message : t.home.punchFailed,
      })
    } finally {
      setSaving(false)
    }
  }

  const enter = (replaceAbsence = false) =>
    punch(() => punchIn(Date.now(), { replaceAbsence }), ({ saved }) => t.home.entered(instantTime(saved.clockIn!)))
  const leave = () =>
    punch(() => punchOut(), ({ saved }) =>
      t.home.left(instantTime(saved.clockOut!), formatBalanceShort(dayResult(saved)!.balance)))
  const leaveOnly = () =>
    punch(() => punchOutOnly(), ({ saved }) => t.home.leftOnly(instantTime(saved.clockOut!)))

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
    before: { text: t.home.status.before, dot: 'bg-muted' },
    running: live?.overtimeMinutes
      ? { text: t.home.status.overtime, dot: 'bg-pos' }
      : { text: t.home.status.running, dot: 'bg-primary' },
    complete: { text: t.home.status.complete, dot: 'bg-pos' },
    incomplete: { text: t.home.status.incomplete, dot: 'bg-warn' },
    absent: { text: t.home.status.absent, dot: 'bg-absence' },
  }[kind]
  const sky = settings.background === 'sky'

  return (
    <div className="flex min-h-[calc(100dvh-4rem-env(safe-area-inset-bottom)-max(0.75rem,env(safe-area-inset-top)))] flex-col gap-3 pb-3 short:gap-2 short:pb-2">
      <h1 className="sr-only">{t.nav.home}</h1>
      <HeroPanel now={now} sky={sky} sun={sunPosition(kind, due, live?.progress)}>
        {(arc) => (
          <>
            <header className="flex items-start justify-between text-(--hero-ink)">
              <div>
                <p className="text-lg font-semibold">{formatLongDay(today)}</p>
                <p className="mt-0.5 flex items-center gap-2 text-sm text-(--hero-soft)">
                  {/* Sul cielo i colori di stato non si leggono: resta il solo testo. */}
                  {!sky && <span className={cx('size-2 rounded-full', status.dot)} aria-hidden />}
                  <span data-testid="status">{status.text}</span>
                </p>
              </div>
              <time className="text-lg font-semibold tabular-nums" aria-label={t.home.now}>{timeOf(now)}</time>
            </header>

            {update ? (
              <Banner icon={<RefreshCw size={20} aria-hidden />} onClick={update}>{t.update.available}</Banner>
            ) : pending[0] ? (
              <Banner icon={<CircleAlert size={20} aria-hidden />} onClick={() => setEditing({ day: pending[0]! })}>
                {formatShortDay(pending[0].date)}: {missingText(pending[0])}
                {pending.length > 1 && t.home.othersPending(pending.length - 1)}
              </Banner>
            ) : staleReminder ? (
              <Banner icon={<Bell size={20} aria-hidden />} onClick={() => setSheet('reminder')}>
                {t.home.calendarChanged}
              </Banner>
            ) : (
              isBackupDue(days, settings.lastBackupAt, now) && (
                <Banner icon={<ShieldCheck size={20} aria-hidden />} href={routeHref('impostazioni')}>
                  {t.home.backupDue}
                </Banner>
              )
            )}

            {arc}
            <section className={cx('flex flex-col items-center justify-center text-center', arc ? 'short:py-0' : 'flex-1 py-2 short:py-0')}>
              {kind === 'before' && due > 0 && (
                <Hero label={t.home.ifYouEnterNow} value={instantTime(hypotheticalExit)} quiet>
                  {closedOvernight
                    ? t.home.closedOvernight(instantTime(closedOvernight.clockOut!))
                    : day?.absence?.minutes
                      ? t.home.workAndAbsence(formatDuration(due), formatDuration(day.absence.minutes), absenceLabel(day.absence.kind))
                      : t.home.workAndBreak(formatDuration(due), plan.breakMinutes)}
                </Hero>
              )}
              {kind === 'before' && due === 0 && (
                <Hero label={holiday ? t.home.holidayToday : t.home.today} value={holiday ?? t.home.free} word quiet>
                  {closedOvernight
                    ? t.home.closedOvernight(instantTime(closedOvernight.clockOut!))
                    : t.home.allOvertime}
                </Hero>
              )}
              {live && due > 0 && (
                <Hero label={live.earlyMark === null ? t.home.expectedExit : t.home.earlyExit} value={instantTime(live.exit)}>
                  {live.remainingSeconds > 0 ? (
                    <>{t.home.remaining[0]}<strong className="font-semibold text-(--hero-ink) tabular-nums" data-testid="countdown">{formatCountdown(live.remainingSeconds)}</strong>{t.home.remaining[1]}</>
                  ) : live.overtimeMinutes > 0 ? (
                    <strong className="font-semibold text-(--hero-pos)" data-testid="overtime">{t.home.overtime(formatBalanceShort(live.overtimeMinutes))}</strong>
                  ) : (
                    <strong className="font-semibold text-(--hero-ink)">{t.home.canLeave}</strong>
                  )}
                  {live.earlyMark !== null && live.overtimeMinutes === 0 && (
                    // Sui telefoni piccoli l'orario ordinario resta nel pulsante "Torna alle …".
                    <span className="short:hidden">{t.home.ordinary(instantTime(live.ordinary))}</span>
                  )}
                </Hero>
              )}
              {live && due === 0 && (
                <Hero label={t.home.overtimeToday} value={formatBalanceShort(live.overtimeMinutes)} word>
                  {t.home.nothingDue}{plan.breakMinutes > 0 && t.home.breakExcluded(plan.breakMinutes)}
                </Hero>
              )}
              {kind === 'complete' && day && result && (
                <Hero label={t.home.actualExit} value={instantTime(day.clockOut!)}>
                  {t.home.worked(formatDuration(result.worked))} · <Balance minutes={result.balance} short plain={sky} />
                </Hero>
              )}
              {kind === 'incomplete' && day && (
                <Hero label={day.clockIn ? t.common.entry : t.common.exit} value={instantTime(day.clockIn ?? day.clockOut!)} quiet>
                  {t.home.incomplete(day.clockIn !== null)}
                </Hero>
              )}
              {kind === 'absent' && day?.absence && result && (
                <Hero label={t.home.today} value={absenceLabel(day.absence.kind)} word>
                  <span className="line-clamp-1">
                    {day.note || (result.balance < 0
                      ? t.home.fromTimeBank(formatDuration(result.balance))
                      : t.home.balanceUnchanged)}
                  </span>
                </Hero>
              )}
              {live && due > 0 && (
                <div
                  role="progressbar"
                  aria-label={t.home.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.floor(live.progress * 100)}
                  className="relative mt-4 h-2.5 w-full rounded-full bg-(--hero-track) short:mt-2.5"
                >
                  <div className="h-full overflow-hidden rounded-full">
                    <div
                      className={cx('h-full rounded-full transition-transform duration-700', !sky && live.progress === 1 ? 'bg-pos' : 'bg-(--hero-fill)')}
                      style={{ transform: `translateX(${(live.progress - 1) * 100}%)` }}
                    />
                  </div>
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
            <LogIn size={24} aria-hidden /> {t.home.punchIn}
          </PunchButton>
        )}
        {kind === 'running' && (
          <PunchButton className="bg-out text-white" disabled={saving} onClick={requestLeave}>
            <LogOut size={24} aria-hidden /> {t.home.punchOut}
          </PunchButton>
        )}
        {kind === 'complete' && (
          <PunchButton className="bg-pos-soft text-pos" disabled>
            <CircleCheck size={24} aria-hidden /> {t.home.dayDone}
          </PunchButton>
        )}
        {kind === 'incomplete' && day && (
          <PunchButton className="bg-primary text-primary-ink" onClick={() => setEditing({ day })}>
            <PencilLine size={24} aria-hidden /> {t.home.completeDay}
          </PunchButton>
        )}
        {kind === 'absent' && day?.absence && (
          <PunchButton
            className="bg-primary-soft text-primary"
            disabled={saving}
            onClick={() => (day.absence!.kind === 'festivita' ? void enter() : setSheet('confirm-absence'))}
          >
            <LogIn size={24} aria-hidden /> {t.home.punchIn}
          </PunchButton>
        )}
        <div className="flex flex-wrap justify-center">
          {kind === 'before' && (
            <>
              <QuietButton onClick={() => setSheet('forgot')}>{t.home.forgotEntry}</QuietButton>
              {!day && due > 0 && <QuietButton onClick={() => setSheet('absence')}>{t.common.markAbsence}</QuietButton>}
            </>
          )}
          {live && due > 0 && live.remainingSeconds > 0 && (
            <QuietButton onClick={() => setSheet('reminder')}>
              <Bell size={16} aria-hidden /> {live.earlyMark === null ? t.home.addToCalendar : t.home.calendar}
            </QuietButton>
          )}
          {live && live.earlyMark !== null && live.overtimeMinutes === 0 && day && (
            <QuietButton onClick={() => void patchDay(day.date, { plannedEarlyMinutes: null })}>
              <Undo2 size={16} aria-hidden /> {t.home.backTo(instantTime(live.ordinary))}
            </QuietButton>
          )}
          {((live && (live.remainingSeconds === 0 || due === 0)) || kind === 'complete' || kind === 'absent') && day && (
            <QuietButton onClick={() => setEditing({ day })}>{t.home.editDay}</QuietButton>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 rounded-3xl bg-card py-3 short:py-1.5">
        <Fact label={t.common.entry} value={day?.clockIn ? instantTime(day.clockIn) : '--:--'} />
        {day && kind !== 'absent' ? (
          <button type="button" className="press rounded-2xl" onClick={() => setSheet('break')}>
            <Fact label={t.common.break} value={<>{day.breakMinutes} min<span className="sr-only">{t.home.editBreak}</span><ChevronRight size={16} className="text-muted" aria-hidden /></>} />
          </button>
        ) : (
          <Fact label={t.common.break} value={kind === 'absent' ? '-' : `${plan.breakMinutes} min`} />
        )}
        {kind === 'complete' && day && due > 0 ? (
          <Fact label={t.home.expected} value={instantTime(expectedExit(day)!)} />
        ) : (
          <Fact label={t.common.exit} value={day?.clockOut ? instantTime(day.clockOut) : '--:--'} />
        )}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-3xl bg-card py-3 pr-3 pl-5 short:py-2">
        <div>
          <p className="text-sm text-muted">{t.common.timeBank}</p>
          <p data-testid="total"><Balance minutes={total} className="text-2xl font-bold" /></p>
        </div>
        {(kind === 'before' || kind === 'running') && due > 0 && !live?.overtimeMinutes && (
          <Button tone="soft" onClick={() => setSheet('early')}>{t.home.leaveEarly}</Button>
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
          title={t.home.markedAs(absenceLabel(day.absence.kind))}
          body={t.home.replaceAbsence}
          confirm={t.home.punchIn}
          onConfirm={() => void enter(true)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'forgot' && (
        <Sheet title={t.home.forgotTitle} onClose={() => setSheet(null)}>
          <p className="text-muted">
            {t.home.forgotBody}
          </p>
          <div className="mt-6 grid gap-2">
            <Button
              onClick={() => {
                setSheet(null)
                setEditing({ newDate: today })
              }}
            >
              {t.home.enterEntry}
            </Button>
            <Button tone="plain" onClick={() => void leaveOnly()}>{t.home.exitOnly}</Button>
          </div>
        </Sheet>
      )}
      {sheet === 'confirm-short' && day?.clockIn && (
        <ConfirmSheet
          title={t.home.shortTitle}
          body={t.home.shortBody(instantTime(day.clockIn))}
          confirm={t.home.shortConfirm}
          danger
          onConfirm={() => void leave()}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'confirm-long' && day?.clockIn && (
        <ConfirmSheet
          title={t.home.longTitle}
          body={t.home.longBody(instantTime(day.clockIn))}
          confirm={t.home.longConfirm}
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
  if (!clockIn && !clockOut) return t.home.missingTimes
  return clockIn ? t.home.missingExit : t.home.missingEntry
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
