import { useEffect, useState } from 'react'
import { dateKeyOf, type DateKey } from '../domain/time'

/** Ora corrente, riallineata subito quando l'app torna in primo piano. */
export function useNow(stepMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      timer = setTimeout(tick, stepMs - (current % stepMs))
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    tick()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', tick)
    }
  }, [stepMs])
  return now
}

export function useToday(): DateKey {
  return dateKeyOf(useNow(60_000))
}
