// Only migrate dashboard settings. Keep the originals intact for older installations.
export function readPreference(key: string) {
  if (typeof window === 'undefined') return null
  try {
    const store = window.localStorage
    const current = store.getItem(key)
    if (current !== null) return current
    const previous = store.getItem(key.replace(/^tokenlens\./, 'codex-lens.'))
    if (previous !== null) {
      try {
        store.setItem(key, previous)
      } catch {
        // Storage can be readable even when the write quota has been reached.
      }
    }
    return previous
  } catch {
    return null
  }
}
