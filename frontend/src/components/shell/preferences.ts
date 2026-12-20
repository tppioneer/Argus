import { useEffect, useState } from 'react'
import type { Preferences } from '../../features/thread/store'

const key = 'argus-v2-focus-settings'
const eventName = 'argus:preferences'
const initial: Preferences = { name: 'Alex Chen', theme: 'light' }

function readPreferences(fallback: Preferences) {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) || 'null')
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const value = raw as Partial<Preferences>
      return {
        ...value,
        name: typeof value.name === 'string' && value.name.trim() ? value.name : fallback.name,
        theme:
          value.theme === 'dark' || value.theme === 'auto' || value.theme === 'light'
            ? value.theme
            : fallback.theme,
      }
    }
  } catch {
    // WebView storage can be disabled. Keep the latest in-memory selection.
  }
  return fallback
}

export function useShellPreferences(): Preferences {
  const [prefs, setPrefs] = useState(() => readPreferences(initial))
  useEffect(() => {
    const sync = (e: Event) => {
      const value = (e as CustomEvent<Preferences>).detail
      if (value) setPrefs(value)
    }
    window.addEventListener(eventName, sync)
    return () => window.removeEventListener(eventName, sync)
  }, [])
  return prefs
}

/** The toolbar changes only the reminder policy, keeping all other settings intact. */
export function useFocusMode(): [boolean, (value: boolean) => void] {
  const prefs = useShellPreferences()
  function setFocus(focus: boolean) {
    const detail = { ...readPreferences(prefs), focus }
    try {
      localStorage.setItem(key, JSON.stringify(detail))
    } catch {
      // Keep the toolbar and profile in sync in the current window.
    }
    window.dispatchEvent(new CustomEvent(eventName, { detail }))
  }
  return [prefs.focus !== false, setFocus]
}
