import { addMinutes, type Instant } from '../domain/time'

const TITLE = 'Uscita dal lavoro'
const compact = (instant: Instant) => `${instant.replace(/[-:Z]/g, '')}00Z`

/** Evento di 5 minuti con avviso all'orario di uscita. */
export function exitIcs(date: string, exit: Instant, nowMs = Date.now()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Timbrature//IT',
    'BEGIN:VEVENT',
    `UID:uscita-${date}@timbrature.app`,
    `DTSTAMP:${new Date(nowMs).toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${compact(exit)}`,
    `DTEND:${compact(addMinutes(exit, 5))}`,
    `SUMMARY:${TITLE}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${TITLE}`,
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
    text: TITLE,
    dates: `${compact(exit)}/${compact(addMinutes(exit, 5))}`,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}
