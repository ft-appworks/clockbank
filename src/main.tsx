import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { UpdateProvider, useUpdate } from './components/UpdatePrompt'
import { t } from './i18n'
import './index.css'
import './ticket.css'

/** Se c'è una versione nuova il pulsante la installa: potrebbe contenere la correzione. */
function CrashScreen() {
  const update = useUpdate()
  const restart = () => {
    // Dalla Home: ricaricare la schermata che si è bloccata la bloccherebbe di nuovo.
    location.hash = ''
    if (update) update()
    else location.reload()
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-content-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold">{t.errors.crashTitle}</h1>
      <p className="text-muted">{t.errors.crashBody}</p>
      <button type="button" className="min-h-12 rounded-2xl bg-primary font-semibold text-primary-ink" onClick={restart}>
        {update ? t.update.apply : t.errors.reload}
      </button>
    </main>
  )
}

/** Un errore di visualizzazione non tocca i dati: lo si dice e si offre di ricaricare. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    if (!this.state.failed) return this.props.children
    return <CrashScreen />
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UpdateProvider>
      <ToastProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </ToastProvider>
    </UpdateProvider>
  </StrictMode>,
)
