import { addMinutes, instantMs, type Instant } from './time'

export interface EarlyExit {
  ordinary: Instant
  early: Instant
  /** Saldo previsto se si esce esattamente all'orario anticipato. */
  residual: number
  /** Si userebbero più minuti di quelli disponibili. */
  overdrawn: boolean
  /** L'orario anticipato è già trascorso. */
  passed: boolean
}

/** Pura simulazione: il saldo reale cambia solo con la timbratura di uscita. */
export function simulateEarlyExit(input: {
  ordinary: Instant
  balance: number
  minutes: number
  nowMs: number
}): EarlyExit {
  const early = addMinutes(input.ordinary, -input.minutes)
  const residual = input.balance - input.minutes
  return {
    ordinary: input.ordinary,
    early,
    residual,
    overdrawn: input.minutes > 0 && residual < 0,
    passed: instantMs(early) < input.nowMs,
  }
}
