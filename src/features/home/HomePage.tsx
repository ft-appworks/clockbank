import {
  Bell, ChevronRight, CircleAlert, CircleCheck, LogIn, LogOut, PencilLine, RefreshCw, ShieldCheck, Undo2,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { SunArc } from '../../components/Sky'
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
    before: t.home.status.before,
    running: live?.overtimeMinutes ? t.home.status.overtime : t.home.status.running,
    complete: t.home.status.complete,
    incomplete: t.home.status.incomplete,
    absent: t.home.status.absent,
  }[kind]
  const sun = { now, position: sunPosition(kind, due, live?.progress) }

  return (
    <div className="flex min-h-[calc(100dvh-var(--tab-space)-max(0.75rem,env(safe-area-inset-top)))] flex-col gap-3 pb-1 short:gap-2">
      <h1 className="sr-only">{t.nav.home}</h1>
      <header className="flex items-start justify-between px-1">
        <div>
          <p className="text-lg font-semibold">{formatLongDay(today)}</p>
          <p className="text-sm text-muted" data-testid="status">{status}</p>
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

      <section className="flex flex-1 flex-col justify-center gap-3 text-center short:gap-1.5">
        {kind === 'before' && due > 0 && (
          <Hero sun={sun} label={t.home.ifYouEnterNow} value={instantTime(hypotheticalExit)} />
        )}
        {kind === 'before' && due === 0 && (
          <Hero sun={sun} label={holiday ? t.home.holidayToday : t.home.today} value={holiday ?? t.home.free} word />
        )}
        {live && due > 0 && (
          <div
            role="progressbar"
            aria-label={t.home.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(live.progress * 100)}
            className="flex flex-1 flex-col justify-center"
          >
            <Hero sun={sun} early={live.earlyMark} label={live.earlyMark === null ? t.home.expectedExit : t.home.earlyExit} value={instantTime(live.exit)} />
          </div>
        )}
        {live && due === 0 && (
          <Hero sun={sun} label={t.home.overtimeToday} value={formatBalanceShort(live.overtimeMinutes)} word />
        )}
        {kind === 'complete' && day && (
          <Hero sun={sun} label={t.home.actualExit} value={instantTime(day.clockOut!)} />
        )}
        {kind === 'incomplete' && day && (
          <Hero sun={sun} label={day.clockIn ? t.common.entry : t.common.exit} value={instantTime(day.clockIn ?? day.clockOut!)} />
        )}
        {kind === 'absent' && day?.absence && (
          <Hero sun={sun} label={t.home.today} value={absenceLabel(day.absence.kind)} word />
        )}

        <div className="flex items-center justify-between gap-3">
          {kind !== 'absent' && <Fact label={t.common.entry} value={day?.clockIn ? instantTime(day.clockIn) : '--:--'} />}
          <p className="flex-1 text-balance text-muted short:text-sm">
            {kind === 'before' && (closedOvernight
              ? t.home.closedOvernight(instantTime(closedOvernight.clockOut!))
              : due === 0
                ? t.home.allOvertime
                : day?.absence?.minutes
                  ? t.home.workAndAbsence(formatDuration(due), formatDuration(day.absence.minutes), absenceLabel(day.absence.kind))
                  : t.home.workAndBreak(formatDuration(due), plan.breakMinutes))}
            {live && due > 0 && (live.remainingSeconds > 0 ? (
              <>{t.home.remaining[0]}<strong className="font-semibold whitespace-nowrap text-ink tabular-nums" data-testid="countdown">{formatCountdown(live.remainingSeconds)}</strong>{t.home.remaining[1]}</>
            ) : live.overtimeMinutes > 0 ? (
              <strong className="font-semibold text-ink" data-testid="overtime">{t.home.overtime(formatBalanceShort(live.overtimeMinutes))}</strong>
            ) : (
              <strong className="font-semibold text-ink">{t.home.canLeave}</strong>
            ))}
            {live && due === 0 && <>{t.home.nothingDue}{plan.breakMinutes > 0 && t.home.breakExcluded(plan.breakMinutes)}</>}
            {kind === 'complete' && result && (
              <>{t.home.worked(formatDuration(result.worked))} <Balance minutes={result.balance} short plain className="block text-ink" /></>
            )}
            {kind === 'incomplete' && day && t.home.incomplete(day.clockIn !== null)}
            {kind === 'absent' && result && (
              <span className="line-clamp-2">
                {day?.note || (result.balance < 0 ? t.home.fromTimeBank(formatDuration(result.balance)) : t.home.balanceUnchanged)}
              </span>
            )}
          </p>
          {kind !== 'absent' && (due > 0 && day?.clockIn && kind !== 'incomplete' ? (
            <Fact label={t.home.expected} value={instantTime(expectedExit(day)!)} />
          ) : (
            <Fact label={t.common.exit} value={day?.clockOut ? instantTime(day.clockOut) : '--:--'} />
          ))}
        </div>
      </section>

      <div className="flex min-h-17 items-center justify-between gap-2 rounded-3xl bg-card py-2.5 pr-2.5 pl-5 short:min-h-15 short:py-1.5">
        <div>
          <p className="text-sm text-muted">{t.common.timeBank}</p>
          <p data-testid="total"><Balance minutes={total} className="text-2xl leading-tight font-bold" /></p>
        </div>
        {(kind === 'before' || kind === 'running') && due > 0 && !live?.overtimeMinutes && (
          <Button onClick={() => setSheet('early')}>{t.home.leaveEarly}</Button>
        )}
      </div>

      {kind !== 'absent' && (day ? (
        <button type="button" className="press flex min-h-12 items-center justify-between rounded-3xl bg-card px-5" onClick={() => setSheet('break')}>
          <span className="text-muted">{t.common.lunchBreak}</span>
          <span className="flex items-center gap-1 font-semibold">{day.breakMinutes} min<span className="sr-only">{t.home.editBreak}</span><ChevronRight size={18} className="text-muted" aria-hidden /></span>
        </button>
      ) : (
        <p className="flex min-h-12 items-center justify-between rounded-3xl bg-card px-5">
          <span className="text-muted">{t.common.lunchBreak}</span>
          <span className="font-semibold">{plan.breakMinutes} min</span>
        </p>
      ))}

      <div className="grid justify-items-center gap-1 short:gap-0">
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
            className="bg-card text-primary"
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

/** Il sole segue il turno; senza ore da fare mostra la posizione reale. */
function sunPosition(kind: string, due: number, progress = 0): number | null {
  if (due === 0 || kind === 'absent' || kind === 'incomplete') return null
  return kind === 'complete' ? 1 : progress
}

function missingText({ clockIn, clockOut }: WorkDay): string {
  if (!clockIn && !clockOut) return t.home.missingTimes
  return clockIn ? t.home.missingExit : t.home.missingEntry
}

/** L'orario sta dentro l'arco del turno; una parola, che può andare a capo, gli sta sotto. */
function Hero({
  sun, early, label, value, word,
}: { sun: { now: number; position: number | null }; early?: number | null; label: string; value: string; word?: boolean }) {
  const text = (
    <>
      <p className="font-medium text-muted">{label}</p>
      <p
        data-testid="hero-time"
        className={cx(
          'font-bold text-ink',
          word
            ? 'text-[clamp(2.25rem,min(13vw,7.5dvh),4rem)] leading-tight tracking-tight text-balance short:text-[min(9vw,5.2dvh)]'
            : 'text-[clamp(4rem,min(23vw,12dvh),6.5rem)] leading-none tracking-tighter',
        )}
      >
        {value}
      </p>
    </>
  )
  return word ? (
    <>
      <SunArc {...sun} compact />
      <div className="py-1">{text}</div>
    </>
  ) : (
    <SunArc {...sun} early={early}>
      <div className="absolute inset-x-0 bottom-3 short:bottom-2">{text}</div>
    </SunArc>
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

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <p className="min-w-16 shrink-0">
      <span className="block text-sm text-muted">{label}</span>
      <span className="block text-lg leading-tight font-semibold tabular-nums">{value}</span>
    </p>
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
