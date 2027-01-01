import { readPreference } from './storage.ts'
import { english } from './english.ts'
import { detailEnglish, detailDynamic } from './detail-en.ts'

const translations: Record<string, string> = { ...english, ...detailEnglish }
const languageKey = 'tokenlens.language'
const themeKey = 'tokenlens.theme'
const system = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: dark)') : undefined

const mode = (value: string | null) => (value === 'dark' || value === 'light' ? value : null)
let language = readPreference(languageKey) === 'en' ? 'en' : 'zh'
let manual = mode(readPreference(themeKey))
const listeners = new Set<() => void>()

export const isEnglish = () => language === 'en'
export const isDark = () => (manual ? manual === 'dark' : !!system?.matches)
export const snapshot = () => language + (isDark() ? '-dark' : '-light')
export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function apply() {
  if (typeof document === 'undefined') return
  const html = document.documentElement
  html.lang = isEnglish() ? 'en' : 'zh-CN'
  html.dataset.theme = isDark() ? 'dark' : 'light'
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', isDark() ? '#0c1320' : '#f5f7fb')
  listeners.forEach((listener) => listener())
}
function save(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* Private browsing can disable storage. */
  }
  apply()
}
export function toggleLanguage() {
  language = isEnglish() ? 'zh' : 'en'
  save(languageKey, language)
}
export function toggleTheme() {
  manual = isDark() ? 'light' : 'dark'
  save(themeKey, manual)
}
if (typeof window !== 'undefined') {
  system?.addEventListener('change', () => {
    if (!manual) apply()
  })
  window.addEventListener('storage', ({ key }) => {
    if (key === languageKey || key === null) language = readPreference(languageKey) === 'en' ? 'en' : 'zh'
    if (key === themeKey || key === null) manual = mode(readPreference(themeKey))
    if (key === null || key === themeKey || key === languageKey) apply()
  })
  apply()
}

export const tr = (zh: string, en: string) => (isEnglish() ? en : zh)
// Translate UI labels only. Identifiers, original messages and column keys stay unchanged.
export const t = (key: string) =>
  !isEnglish() ? key : Object.hasOwn(translations, key) ? translations[key] : (detailDynamic(key) ?? key)
export const count = (n: number, zh: string, singular: string, plural = singular + 's') =>
  n.toLocaleString('en-US') + ' ' + tr(zh, n === 1 ? singular : plural)
export const turnNo = (n: number | undefined) => tr(`第 ${n} 轮`, `Turn ${n}`)
