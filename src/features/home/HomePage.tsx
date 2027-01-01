import {
  Bell, ChevronRight, CircleAlert, CircleCheck, LogIn, LogOut, PencilLine, RefreshCw, ShieldCheck, Undo2,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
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
  addMinutes, dateKeyOf, formatLongDay, formatShortDay, instantTime, minutesBetween, timeOf, toInstant, type Instant,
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

  return (
    <div className="flex min-h-[calc(100dvh-var(--tab-space)-max(0.75rem,env(safe-area-inset-top)))] flex-col gap-3 pb-1 short:gap-2">
      <h1 className="sr-only">{t.nav.home}</h1>
      <header className="flex items-start justify-between">
        <div>
          <p className="text-xl leading-tight font-bold tracking-tight">{formatLongDay(today)}</p>
          <p className="text-muted" data-testid="status">{status}</p>
        </div>
        <time className="font-mono text-lg leading-tight font-medium" aria-label={t.home.now}>{timeOf(now)}</time>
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

      <section className="timecard flex flex-1 flex-col">
        <div className="timecard-main flex flex-1 flex-col bg-card px-5 pt-4 pb-4 short:pt-3 short:pb-2.5">
          {kind === 'before' && due > 0 && (
            <Figure label={t.home.ifYouEnterNow} value={instantTime(hypotheticalExit)}>
              {closedOvernight
                ? t.home.closedOvernight(instantTime(closedOvernight.clockOut!))
                : day?.absence?.minutes
                  ? t.home.workAndAbsence(formatDuration(due), formatDuration(day.absence.minutes), absenceLabel(day.absence.kind))
                  : t.home.workAndBreak(formatDuration(due), plan.breakMinutes)}
            </Figure>
          )}
          {kind === 'before' && due === 0 && (
            <Figure label={holiday ? t.home.holidayToday : t.home.today} value={holiday ?? t.home.free} word>
              {closedOvernight ? t.home.closedOvernight(instantTime(closedOvernight.clockOut!)) : t.home.allOvertime}
            </Figure>
          )}
          {live && due > 0 && (
            <Figure label={live.earlyMark === null ? t.home.expectedExit : t.home.earlyExit} value={instantTime(live.exit)}>
              {live.remainingSeconds > 0 ? (
                <>{t.home.remaining[0]}<strong className="font-semibold whitespace-nowrap text-ink tabular-nums" data-testid="countdown">{formatCountdown(live.remainingSeconds)}</strong>{t.home.remaining[1]}</>
              ) : live.overtimeMinutes > 0 ? (
                <strong className="font-semibold text-pos" data-testid="overtime">{t.home.overtime(formatBalanceShort(live.overtimeMinutes))}</strong>
              ) : (
                <strong className="font-semibold text-ink">{t.home.canLeave}</strong>
              )}
            </Figure>
          )}
          {live && due === 0 && (
            <Figure label={t.home.overtimeToday} value={formatBalanceShort(live.overtimeMinutes)} word>
              {t.home.nothingDue}{plan.breakMinutes > 0 && t.home.breakExcluded(plan.breakMinutes)}
            </Figure>
          )}
          {kind === 'complete' && day && result && (
            <Figure label={t.home.actualExit} value={instantTime(day.clockOut!)}>
              {t.home.worked(formatDuration(result.worked))} <Balance minutes={result.balance} short className="ml-1" />
            </Figure>
          )}
          {kind === 'incomplete' && day && (
            <Figure label={day.clockIn ? t.common.entry : t.common.exit} value={instantTime(day.clockIn ?? day.clockOut!)}>
              {t.home.incomplete(day.clockIn !== null)}
            </Figure>
          )}
          {kind === 'absent' && day?.absence && result && (
            <Figure label={t.home.today} value={absenceLabel(day.absence.kind)} word>
              {day.note || (result.balance < 0 ? t.home.fromTimeBank(formatDuration(result.balance)) : t.home.balanceUnchanged)}
            </Figure>
          )}
          {live && due > 0 && day?.clockIn && (
            <div
              role="progressbar"
              aria-label={t.home.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.floor(live.progress * 100)}
              className="flex flex-1 flex-col pt-5 short:pt-2"
            >
              <Hours from={day.clockIn} to={live.ordinary} progress={live.progress} early={live.earlyMark} />
            </div>
          )}
          {kind === 'before' && due > 0 && (
            <div className="flex flex-1 flex-col pt-5 short:pt-2"><Hours from={toInstant(now)} to={hypotheticalExit} progress={0} /></div>
          )}
          {kind === 'complete' && day?.clockIn && due > 0 && (
            <div className="flex flex-1 flex-col pt-5 short:pt-2"><Hours from={day.clockIn} to={expectedExit(day)!} progress={1} /></div>
          )}
        </div>

        {kind !== 'absent' && (
          <div className="timecard-stub grid grid-cols-3 items-start gap-2 bg-card px-5 pt-3 pb-4 short:pt-2 short:pb-3">
            <Stamp label={t.common.entry} time={day?.clockIn ?? null} />
            {day ? (
              <button type="button" className="press -my-1 flex min-h-11 flex-col items-center rounded-xl py-1" onClick={() => setSheet('break')}>
                <span className="text-sm text-muted">{t.common.break}</span>
                <span className="mt-1 flex items-center font-mono text-lg leading-tight whitespace-nowrap">{day.breakMinutes} min<span className="sr-only">{t.home.editBreak}</span><ChevronRight size={16} className="-mr-1 text-muted" aria-hidden /></span>
              </button>
            ) : (
              <p className="flex flex-col items-center">
                <span className="text-sm text-muted">{t.common.break}</span>
                <span className="mt-1 font-mono text-lg leading-tight whitespace-nowrap">{plan.breakMinutes} min</span>
              </p>
            )}
            <Stamp label={t.common.exit} time={day?.clockOut ?? null} end />
          </div>
        )}
      </section>

      <div className="label flex min-h-16 items-center justify-between gap-2 bg-card py-2 pr-3 pl-5 short:min-h-14 short:py-1">
        <div>
          <p className="text-sm text-muted">{t.common.timeBank}</p>
          <p data-testid="total"><Balance minutes={total} className="text-2xl leading-tight font-bold" /></p>
        </div>
        {(kind === 'before' || kind === 'running') && due > 0 && !live?.overtimeMinutes && (
          <Button tone="soft" className="min-h-11!" onClick={() => setSheet('early')}>{t.home.leaveEarly}</Button>
        )}
      </div>

      <div className="grid justify-items-center gap-1 short:gap-0">
        {kind === 'before' && (
          <PunchButton className="bg-in text-in-ink" disabled={saving} onClick={() => void enter()}>
            <LogIn size={24} aria-hidden /> {t.home.punchIn}
          </PunchButton>
        )}
        {kind === 'running' && (
          <PunchButton className="bg-out text-out-ink" disabled={saving} onClick={requestLeave}>
            <LogOut size={24} aria-hidden /> {t.home.punchOut}
          </PunchButton>
        )}
        {kind === 'complete' && (
          <PunchButton className="bg-pos-soft text-pos opacity-100! shadow-none!" disabled>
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

function missingText({ clockIn, clockOut }: WorkDay): string {
  if (!clockIn && !clockOut) return t.home.missingTimes
  return clockIn ? t.home.missingExit : t.home.missingEntry
}

/** Ciò che conta adesso, grande e allineato a sinistra come su un cartellino. */
function Figure({ label, value, word, children }: { label: string; value: string; word?: boolean; children: ReactNode }) {
  return (
    <>
      <p className="font-medium text-muted">{label}</p>
      <p
        data-testid="hero-time"
        className={cx(
          '-ml-0.5 font-bold text-ink',
          word
            ? 'py-1 text-[clamp(2.25rem,min(12vw,7dvh),3.5rem)] leading-none tracking-tight text-balance short:text-[min(9vw,5.2dvh)]'
            : 'text-[clamp(4rem,min(31vw,14dvh),8.5rem)] leading-[0.95] max-[359px]:text-[26vw] short:text-[min(26vw,12.25dvh)] tracking-[-0.05em]',
        )}
      >
        {value}
      </p>
      <p className="mt-1.5 text-balance text-muted short:mt-1">{children}</p>
    </>
  )
}

/** Il turno a scomparti, uno per ogni ora: si riempiono man mano che il tempo passa. */
function Hours({ from, to, progress, early = null }: { from: Instant; to: Instant; progress: number; early?: number | null }) {
  const total = Math.max(1, minutesBetween(from, to))
  const first = 60 - Number(instantTime(from).slice(3))
  const marks = Array.from({ length: Math.max(0, Math.ceil((total - first) / 60)) }, (_, i) => first + i * 60)
  return (
    <div className="flex flex-1 flex-col justify-end" aria-hidden>
      <div className="relative max-h-28 min-h-3 flex-1">
        {[0, ...marks].map((start, i) => {
          const end = marks[i] ?? total
          const filled = Math.min(1, Math.max(0, (progress * total - start) / (end - start)))
          return (
            <span key={start} className="absolute inset-y-0 px-px" style={{ left: `${(start / total) * 100}%`, width: `${((end - start) / total) * 100}%` }}>
              <span className="slot block h-full [--tint:var(--hour)]"><i className="origin-left!" style={{ transform: `scaleX(${filled})` }} /></span>
            </span>
          )
        })}
        {early !== null && <i className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${early * 100}%` }} />}
      </div>
      <div className="relative mt-1 h-4 font-mono text-xs leading-4 text-muted">
        {marks.map((at) => at / total > 0.03 && at / total < 0.97 && (
          <span key={at} className="absolute -translate-x-1/2" style={{ left: `${(at / total) * 100}%` }}>
            {Number(instantTime(toInstant(Date.parse(from) + at * 60_000)).slice(0, 2))}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Un orario timbrato, oppure la casella ancora vuota. */
function Stamp({ label, time, end }: { label: string; time: Instant | null; end?: boolean }) {
  // Il timbro cade solo quando si timbra, non a ogni apertura della Home.
  const [atOpening] = useState(time)
  return (
    <p className={cx('flex flex-col', end ? 'items-end' : 'items-start')}>
      <span className="text-sm text-muted">{label}</span>
      <span className={cx('mt-1 font-mono text-lg leading-tight', time ? 'stamp' : 'stamp-blank', time !== atOpening && 'stamp-in')}>{time ? instantTime(time) : '--:--'}</span>
    </p>
  )
}

function PunchButton({ className, ...props }: React.ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'key flex min-h-[4.5rem] w-full items-center justify-center gap-3 rounded-3xl text-xl font-bold short:min-h-15',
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
      className="press inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-medium text-ink underline decoration-(--axis) underline-offset-4"
    />
  )
}

function Banner({
  icon, children, onClick, href,
}: { icon: ReactNode; children: ReactNode; onClick?: () => void; href?: string }) {
  const className =
    'press fade-in flex min-h-12 w-full items-center gap-3 rounded-2xl border border-dashed border-(--nav-ink) bg-warn-soft px-4 py-2 text-left text-sm font-semibold text-warn'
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
