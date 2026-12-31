import { dateKeyOf, type DateKey } from './time'

const ROME = { latitude: 41.9, longitude: 12.5 }
const RAD = Math.PI / 180
const MINUTE = 60_000

/** Alba e tramonto a Roma (formula NOAA semplificata, precisa a pochi minuti). */
export function sunTimes(date: DateKey): { sunrise: number; sunset: number } {
  const midnight = Date.parse(`${date}T00:00:00Z`)
  const dayOfYear = (midnight - Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000
  const g = ((2 * Math.PI) / 365) * dayOfYear
  const equationOfTime =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const declination =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  const latitude = ROME.latitude * RAD
  const hourAngle =
    Math.acos(
      Math.cos(90.833 * RAD) / (Math.cos(latitude) * Math.cos(declination)) -
        Math.tan(latitude) * Math.tan(declination),
    ) / RAD
  const noon = 720 - 4 * ROME.longitude - equationOfTime
  return {
    sunrise: midnight + (noon - 4 * hourAngle) * MINUTE,
    sunset: midnight + (noon + 4 * hourAngle) * MINUTE,
  }
}

export type SkyPhase = 'dawn' | 'day' | 'sunset' | 'night'

export function skyPhase(nowMs: number): SkyPhase {
  const { sunrise, sunset } = sunTimes(dateKeyOf(nowMs))
  if (nowMs < sunrise - 35 * MINUTE || nowMs > sunset + 30 * MINUTE) return 'night'
  if (nowMs < sunrise + 50 * MINUTE) return 'dawn'
  return nowMs < sunset - 60 * MINUTE ? 'day' : 'sunset'
}
