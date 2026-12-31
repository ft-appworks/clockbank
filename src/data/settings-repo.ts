import { phoneLanguage } from '../i18n'
import { DEFAULT_SETTINGS, db, type Settings } from './db'

/**
 * Chi usa l'app da prima delle lingue ha impostazioni senza `language` e resta in italiano.
 * Senza impostazioni salvate è il primo avvio: si propone la lingua del telefono.
 */
export async function getSettings(store = db): Promise<Settings> {
  const saved = await store.settings.get('main')
  return { ...DEFAULT_SETTINGS, ...(saved ?? { language: phoneLanguage() }) }
}

export async function updateSettings(
  patch: Partial<Omit<Settings, 'id'>>,
  store = db,
): Promise<void> {
  await store.transaction('rw', store.settings, async () => {
    await store.settings.put({ ...(await getSettings(store)), ...patch })
  })
}
