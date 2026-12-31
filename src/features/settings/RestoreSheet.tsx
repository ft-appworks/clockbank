import { useEffect, useState } from 'react'
import { useToast } from '../../components/Toast'
import { Button, Sheet } from '../../components/ui'
import {
  BackupError, parseBackup, previewRestore, restoreBackup, undoRestore,
  type Backup, type RestoreMode, type RestorePreview,
} from '../../data/backup'
import { dateKeyOf, formatFullDay } from '../../domain/time'

const count = (n: number) => `${n} ${n === 1 ? 'giornata' : 'giornate'}`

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
        if (!cancelled) setError(e instanceof BackupError ? e.message : 'Il file non si riesce a leggere.')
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
        message: 'Dati ripristinati',
        durationMs: 10_000,
        action: { label: 'Annulla', run: () => void undoRestore() },
      })
      onClose()
    } catch {
      setError('Ripristino non riuscito: i dati sul telefono sono rimasti quelli di prima.')
      setBusy(false)
    }
  }

  // Senza giornate non c'è nulla da unire: "Unisci" lascerebbe fuori il saldo iniziale.
  const isEmpty = loaded?.preview.onDevice === 0

  return (
    <Sheet title="Ripristina backup" onClose={onClose}>
      {error ? (
        <p role="alert" className="rounded-2xl bg-neg-soft px-4 py-3 font-medium text-neg">{error}</p>
      ) : !loaded ? (
        <p className="py-6 text-muted">Lettura del file…</p>
      ) : (
        <>
          <p className="text-muted">
            Backup di {formatFullDay(dateKeyOf(Date.parse(loaded.backup.exportedAt))).toLowerCase()} con{' '}
            {count(loaded.preview.inBackup)}.{' '}
            {isEmpty
              ? 'Verranno ripristinate anche le impostazioni e il saldo iniziale.'
              : `Sul telefono ora ce ne sono ${loaded.preview.onDevice}.`}
          </p>
          {isEmpty ? (
            <Button className="mt-5 w-full" disabled={busy} onClick={() => void restore('replace')}>
              Ripristina
            </Button>
          ) : (
          <div className="mt-5 grid gap-4">
            <div>
              <Button className="w-full" disabled={busy || loaded.preview.mergeChanges === 0} onClick={() => void restore('merge')}>
                Unisci
              </Button>
              <p className="mt-1.5 px-1 text-sm text-muted">
                {loaded.preview.mergeChanges === 0
                  ? 'Non c\'è nulla di nuovo da unire.'
                  : `Aggiorna ${count(loaded.preview.mergeChanges)}. Per ogni data vince la modifica più recente; le impostazioni non cambiano.`}
              </p>
            </div>
            <div>
              <Button tone="danger" className="w-full" disabled={busy} onClick={() => void restore('replace')}>
                Sostituisci tutto
              </Button>
              <p className="mt-1.5 px-1 text-sm text-muted">
                Elimina i dati presenti e riporta l'app esattamente al backup, impostazioni comprese.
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
        aria-label="Scegli il file di backup"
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
