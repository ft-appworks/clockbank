import { addMinutes, type Instant } from '../domain/time'
import { t } from '../i18n'

const compact = (instant: Instant) => `${instant.replace(/[-:Z]/g, '')}00Z`

/** Evento di 5 minuti con avviso all'orario di uscita. */
export function exitIcs(date: string, exit: Instant, nowMs = Date.now()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ClockBank//IT',
    'BEGIN:VEVENT',
    `UID:uscita-${date}@clockbank.app`,
    `DTSTAMP:${new Date(nowMs).toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${compact(exit)}`,
    `DTEND:${compact(addMinutes(exit, 5))}`,
    `SUMMARY:${t.reminder.eventTitle}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${t.reminder.eventTitle}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

export function googleCalendarUrl(exit: Instant): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: t.reminder.eventTitle,
    dates: `${compact(exit)}/${compact(addMinutes(exit, 5))}`,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}
