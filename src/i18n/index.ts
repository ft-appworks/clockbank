import { en } from './en'
import { it, type Dictionary } from './it'

export type Language = 'it' | 'en'
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'it', label: 'Italiano' },
  { value: 'en', label: 'English' },
]

const DICTIONARIES: Record<Language, Dictionary> = { it, en }
const LOCALES: Record<Language, string> = { it: 'it-IT', en: 'en-GB' }

let current: Language = 'it'

/** Testi nella lingua attiva. Va letto quando serve, mai copiato in una costante di modulo. */
export let t: Dictionary = it

/** App ricrea le schermate quando la lingua cambia, quindi ogni testo viene riletto. */
export function setLanguage(language: Language) {
  current = language
  t = DICTIONARIES[language]
}

export const language = () => current
export const locale = () => LOCALES[current]

/** Lingua proposta al primo avvio. */
export const phoneLanguage = (): Language =>
  globalThis.navigator?.language?.toLowerCase().startsWith('it') === false ? 'en' : 'it'
