import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, use, useMemo } from 'react'
import { activeDays } from '../data/days-repo'
import type { Settings } from '../data/db'
import { getSettings } from '../data/settings-repo'
import { buildLedger, totalBalance, type LedgerRow } from '../domain/balance'
import type { WorkDay } from '../domain/workday'
import { useToday } from './useNow'

export interface AppData {
  days: WorkDay[]
  settings: Settings
  ledger: LedgerRow[]
  total: number
}

/** Legge dal database e si aggiorna da solo a ogni modifica. undefined = in caricamento. */
export function useLoadData(): AppData | undefined {
  const days = useLiveQuery(() => activeDays())
  const settings = useLiveQuery(() => getSettings())
  const today = useToday()
  return useMemo(() => {
    if (!days || !settings) return undefined
    const ledger = buildLedger(days, settings.initialBalance, today)
    return { days, settings, ledger, total: totalBalance(ledger, settings.initialBalance) }
  }, [days, settings, today])
}

export const DataContext = createContext<AppData | null>(null)

export function useData(): AppData {
  const data = use(DataContext)
  if (!data) throw new Error('useData richiede DataContext')
  return data
}

/** L'aspetto scelto nelle Impostazioni: il Ticket oppure, altrimenti, il Cielo. */
export const useTicket = () => useData().settings.background === 'plain'
