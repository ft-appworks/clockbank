import { useEffect, useState } from 'react'
import { useToast } from '../../components/Toast'
import { Button, Sheet } from '../../components/ui'
import {
  BackupError, parseBackup, previewRestore, restoreBackup, undoRestore,
  type Backup, type RestoreMode, type RestorePreview,
} from '../../data/backup'
import { dateKeyOf, formatFullDay, inSentence } from '../../domain/time'
import { t } from '../../i18n'

export function RestoreSheet({ file, onClose }: { file: File; onClose: () => void }) {
  const toast = useToast()
  const [loaded, setLoaded] = useState<{ backup: Backup; preview: RestorePreview } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const backup = parseBackup(await file.text())
        const preview = await previewRestore(backup)
        if (!cancelled) setLoaded({ backup, preview })
      } catch (e) {
        if (!cancelled) setError(e instanceof BackupError ? e.message : t.restore.unreadable)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [file])

  const restore = async (mode: RestoreMode) => {
    if (!loaded || busy) return
    setBusy(true)
    try {
      await restoreBackup(loaded.backup, mode)
      toast({
        message: t.restore.restored,
        durationMs: 10_000,
        action: { label: t.common.cancel, run: () => void undoRestore() },
      })
      onClose()
    } catch {
      setError(t.restore.failed)
      setBusy(false)
    }
  }

  // Senza giornate non c'è nulla da unire: "Unisci" lascerebbe fuori il saldo iniziale.
  const isEmpty = loaded?.preview.onDevice === 0

  return (
    <Sheet title={t.restore.title} onClose={onClose}>
      {error ? (
        <p role="alert" className="rounded-2xl bg-neg-soft px-4 py-3 font-medium text-neg">{error}</p>
      ) : !loaded ? (
        <p className="py-6 text-muted">{t.restore.reading}</p>
      ) : (
        <>
          <p className="text-muted">
            {t.restore.summary(
              inSentence(formatFullDay(dateKeyOf(Date.parse(loaded.backup.exportedAt)))),
              loaded.preview.inBackup,
            )}
            {isEmpty ? t.restore.withSettings : t.restore.onDevice(loaded.preview.onDevice)}
          </p>
          {isEmpty ? (
            <Button className="mt-5 w-full" disabled={busy} onClick={() => void restore('replace')}>
              {t.restore.restore}
            </Button>
          ) : (
          <div className="mt-5 grid gap-4">
            <div>
              <Button className="w-full" disabled={busy || loaded.preview.mergeChanges === 0} onClick={() => void restore('merge')}>
                {t.restore.merge}
              </Button>
              <p className="mt-1.5 px-1 text-sm text-muted">
                {loaded.preview.mergeChanges === 0
                  ? t.restore.nothingToMerge
                  : t.restore.mergeHint(loaded.preview.mergeChanges)}
              </p>
            </div>
            <div>
              <Button tone="danger" className="w-full" disabled={busy} onClick={() => void restore('replace')}>
                {t.restore.replace}
              </Button>
              <p className="mt-1.5 px-1 text-sm text-muted">
                {t.restore.replaceHint}
              </p>
            </div>
          </div>
          )}
        </>
      )}
    </Sheet>
  )
}

/** Pulsante che apre la scelta del file e poi l'anteprima del ripristino. */
export function useRestorePicker() {
  const [file, setFile] = useState<File | null>(null)
  return {
    input: (
      <input
        type="file"
        accept=".json,application/json"
        aria-label={t.restore.choose}
        className="sr-only"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null)
          e.target.value = ''
        }}
      />
    ),
    sheet: file && <RestoreSheet file={file} onClose={() => setFile(null)} />,
  }
}
