import { DEFAULT_SETTINGS, db, type Settings } from './db'

export async function getSettings(store = db): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await store.settings.get('main')) }
}

export async function updateSettings(
  patch: Partial<Omit<Settings, 'id'>>,
  store = db,
): Promise<void> {
  await store.transaction('rw', store.settings, async () => {
    await store.settings.put({ ...(await getSettings(store)), ...patch })
  })
}
