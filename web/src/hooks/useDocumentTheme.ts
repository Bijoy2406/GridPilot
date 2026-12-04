import { useSyncExternalStore } from 'react'

type Theme = 'light' | 'dark'

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

const snapshot = (): Theme => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'

/** The theme ThemeToggle applies to <html data-theme>; re-renders when it changes. */
export function useDocumentTheme(): Theme {
  return useSyncExternalStore(subscribe, snapshot, () => 'light')
}
