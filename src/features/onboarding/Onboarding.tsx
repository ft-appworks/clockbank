import { useState } from 'react'
import { Button, Card, DurationInput } from '../../components/ui'
import { updateSettings } from '../../data/settings-repo'
import { defaultSchedule } from '../../domain/schedule'
import { LIMITS } from '../../domain/validation'
import { isIos, isStandalone, useInstall } from '../../hooks/useInstall'
import { useData } from '../../hooks/useData'
import { useRestorePicker } from '../settings/RestoreSheet'
import { IosInstallSteps, SignedDuration } from '../settings/SettingsPage'

export function Onboarding() {
  const { settings } = useData()
  const { canPrompt, install } = useInstall()
  const [skipInstall, setSkipInstall] = useState(false)
  const [target, setTarget] = useState(settings.schedule[0]!.targetMinutes)
  const [pause, setPause] = useState(settings.schedule[0]!.breakMinutes)
  const [initial, setInitial] = useState(settings.initialBalance)
  const restore = useRestorePicker()

  if (isIos() && !isStandalone() && !skipInstall) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-5 py-8">
        <Header text="Installala prima di iniziare: i dati inseriti qui in Safari potrebbero non passare all'app sulla schermata Home." />
        <Card className="p-5"><IosInstallSteps /></Card>
        <Button tone="ghost" onClick={() => setSkipInstall(true)}>Continua comunque nel browser</Button>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-5 py-8">
      <Header text="Controlla questi valori. Dalle Impostazioni potrai cambiarli, anche giorno per giorno." />
      <form
        className="grid gap-6"
        onSubmit={(e) => {
          e.preventDefault()
          void navigator.storage?.persist?.()
          void updateSettings({
            schedule: defaultSchedule(Math.min(target, LIMITS.target), Math.min(pause, LIMITS.break)),
            initialBalance: initial || 0,
            onboarded: true,
          })
        }}
      >
        <Card className="grid gap-5 p-5">
          <div>
            <h2 className="mb-1.5 text-sm font-medium text-muted">Ore di lavoro, da lunedì a venerdì</h2>
            <DurationInput label="Ore di lavoro al giorno" value={target} onChange={setTarget} />
          </div>
          <div>
            <h2 className="mb-1.5 text-sm font-medium text-muted">Pausa pranzo</h2>
            <DurationInput label="Pausa pranzo" value={pause} onChange={setPause} maxHours={4} />
          </div>
          <div>
            <h2 className="mb-1.5 text-sm font-medium text-muted">Banca ore già accumulata</h2>
            <SignedDuration label="Banca ore già accumulata" value={initial} onChange={setInitial} maxHours={999} />
          </div>
        </Card>
        <div className="grid gap-2">
          {canPrompt && <Button tone="soft" onClick={() => void install()}>Installa sulla schermata Home</Button>}
          <Button type="submit" className="min-h-14">Inizia</Button>
          <label className="press flex min-h-12 items-center justify-center rounded-2xl font-semibold text-primary focus-within:outline-2 focus-within:outline-primary">
            Ho già un backup
            {restore.input}
          </label>
        </div>
      </form>
      {restore.sheet}
    </main>
  )
}

function Header({ text }: { text: string }) {
  return (
    <header>
      <img src="./icon.svg" alt="" className="size-16" />
      <h1 className="mt-4 text-3xl font-bold tracking-tight">ClockBank</h1>
      <p className="mt-2 text-muted">{text}</p>
    </header>
  )
}
