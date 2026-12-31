import { useState } from 'react'
import { Button, Card, DurationInput, Segmented } from '../../components/ui'
import { updateSettings } from '../../data/settings-repo'
import { defaultSchedule } from '../../domain/schedule'
import { LIMITS } from '../../domain/validation'
import { isIos, isStandalone, useInstall } from '../../hooks/useInstall'
import { useData } from '../../hooks/useData'
import { LANGUAGES, t, type Language } from '../../i18n'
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
        <Header text={t.onboarding.installFirst} />
        <Card className="p-5"><IosInstallSteps /></Card>
        <Button tone="ghost" onClick={() => setSkipInstall(true)}>{t.onboarding.stayInBrowser}</Button>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-5 py-8">
      <Header text={t.onboarding.check} />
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
            <h2 className="mb-1.5 text-sm font-medium text-muted">{t.onboarding.hours}</h2>
            <DurationInput label={t.onboarding.hoursField} value={target} onChange={setTarget} />
          </div>
          <div>
            <h2 className="mb-1.5 text-sm font-medium text-muted">{t.common.lunchBreak}</h2>
            <DurationInput label={t.common.lunchBreak} value={pause} onChange={setPause} maxHours={4} />
          </div>
          <div>
            <h2 className="mb-1.5 text-sm font-medium text-muted">{t.onboarding.accumulated}</h2>
            <SignedDuration label={t.onboarding.accumulated} value={initial} onChange={setInitial} maxHours={999} />
          </div>
        </Card>
        <div className="grid gap-2">
          {canPrompt && <Button tone="soft" onClick={() => void install()}>{t.onboarding.install}</Button>}
          <Button type="submit" className="min-h-14">{t.onboarding.start}</Button>
          <label className="press flex min-h-12 items-center justify-center rounded-2xl font-semibold text-primary focus-within:outline-2 focus-within:outline-primary">
            {t.onboarding.haveBackup}
            {restore.input}
          </label>
        </div>
      </form>
      {restore.sheet}
    </main>
  )
}

function Header({ text }: { text: string }) {
  const { settings } = useData()
  return (
    <header>
      <div className="flex items-start justify-between gap-4">
        <img src="./icon.svg" alt="" className="size-16" />
        <div className="w-48">
          <Segmented<Language>
            label={t.settings.language}
            value={settings.language}
            onChange={(language) => void updateSettings({ language })}
            options={LANGUAGES}
          />
        </div>
      </div>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">ClockBank</h1>
      <p className="mt-2 text-muted">{text}</p>
    </header>
  )
}
