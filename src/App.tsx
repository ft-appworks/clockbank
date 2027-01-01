import { useEffect } from 'react'
import { NavBar } from './components/NavBar'
import { Sky } from './components/Sky'
import { HistoryPage } from './features/history/HistoryPage'
import { ExitAlert } from './features/home/ExitAlert'
import { HomePage } from './features/home/HomePage'
import { Onboarding } from './features/onboarding/Onboarding'
import { SettingsPage } from './features/settings/SettingsPage'
import { StatsPage } from './features/stats/StatsPage'
import { DataContext, useLoadData } from './hooks/useData'
import { useHashRoute } from './hooks/useHashRoute'
import { useTheme } from './hooks/useTheme'
import { setLanguage } from './i18n'

const PAGES = {
  home: HomePage,
  storico: HistoryPage,
  statistiche: StatsPage,
  impostazioni: SettingsPage,
}

export function App() {
  const data = useLoadData()
  const route = useHashRoute()
  useTheme(data?.settings.theme)
  useEffect(() => {
    // Senza graffe si restituirebbe il valore di scrollTo, che nei Chrome recenti è una Promise.
    window.scrollTo(0, 0)
  }, [route])

  const language = data?.settings.language
  useEffect(() => {
    if (language) document.documentElement.lang = language
  }, [language])

  const onboarded = data?.settings.onboarded
  useEffect(() => {
    // A ogni avvio, così vale anche per chi è partito da un backup.
    if (onboarded) void navigator.storage?.persist?.()
  }, [onboarded])

  if (!data) return null
  // Prima di disegnare: le schermate leggono i testi mentre si creano. La chiave le ricrea al cambio.
  setLanguage(data.settings.language)
  if (!data.settings.onboarded) {
    return (
      <DataContext value={data} key={language}>
        <Sky />
        <Onboarding />
      </DataContext>
    )
  }
  const Page = PAGES[route]
  return (
    <DataContext value={data} key={language}>
      <Sky />
      <main
        key={route}
        className="fade-in mx-auto max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-(--tab-space)"
      >
        <Page />
      </main>
      <NavBar route={route} />
      <ExitAlert />
    </DataContext>
  )
}
