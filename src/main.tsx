import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ToastProvider } from './components/Toast'
import { UpdatePrompt } from './components/UpdatePrompt'
import { t } from './i18n'
import './index.css'

/** Un errore di visualizzazione non tocca i dati: lo si dice e si offre di ricaricare. */
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  /** Dalla Home: ricaricare la schermata che si è bloccata la bloccherebbe di nuovo. */
  restart = () => {
    location.hash = ''
    location.reload()
  }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto grid min-h-dvh max-w-sm place-content-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-bold">{t.errors.crashTitle}</h1>
        <p className="text-muted">{t.errors.crashBody}</p>
        <button type="button" className="min-h-12 rounded-2xl bg-primary font-semibold text-primary-ink" onClick={this.restart}>
          {t.errors.reload}
        </button>
      </main>
    )
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
      {/* Fuori da ErrorBoundary: se l'app si blocca, la versione corretta si può installare. */}
      <UpdatePrompt />
    </ToastProvider>
  </StrictMode>,
)
