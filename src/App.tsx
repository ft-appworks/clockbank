import { useEffect } from 'react'
import { NavBar } from './components/NavBar'
import { SkyVeil } from './components/Sky'
import { HistoryPage } from './features/history/HistoryPage'
import { ExitAlert } from './features/home/ExitAlert'
import { HomePage } from './features/home/HomePage'
import { Onboarding } from './features/onboarding/Onboarding'
import { SettingsPage } from './features/settings/SettingsPage'
import { StatsPage } from './features/stats/StatsPage'
import { DataContext, useLoadData } from './hooks/useData'
import { useHashRoute } from './hooks/useHashRoute'
import { useNow } from './hooks/useNow'
import { useTheme } from './hooks/useTheme'

const PAGES = {
  home: HomePage,
  storico: HistoryPage,
  statistiche: StatsPage,
  impostazioni: SettingsPage,
}

export function App() {
  const data = useLoadData()
  const route = useHashRoute()
  const now = useNow(60_000)
  useTheme(data?.settings.theme)
  useEffect(() => {
    // Senza graffe si restituirebbe il valore di scrollTo, che nei Chrome recenti è una Promise.
    window.scrollTo(0, 0)
  }, [route])

  if (!data) return null
  if (!data.settings.onboarded) {
    return (
      <DataContext value={data}>
        <Onboarding />
      </DataContext>
    )
  }
  const Page = PAGES[route]
  return (
    <DataContext value={data}>
      {route !== 'home' && data.settings.background === 'sky' && <SkyVeil now={now} />}
      <main
        key={route}
        className="fade-in mx-auto max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(4rem+env(safe-area-inset-bottom))]"
      >
        <Page />
      </main>
      <NavBar route={route} />
      <ExitAlert />
    </DataContext>
  )
}
