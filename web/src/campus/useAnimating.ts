import { useEffect, useState, type RefObject } from 'react'
import { isAnimating } from './perf'

/**
 * True while the scene should animate: the tab is visible, the element is on screen and motion is not reduced.
 * Without IntersectionObserver the element counts as on screen.
 */
export function useAnimating(ref: RefObject<Element | null>, reduced: boolean): boolean {
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)
  const [onScreen, setOnScreen] = useState(true)

  useEffect(() => {
    const onChange = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onChange)
    onChange()
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      const last = entries[entries.length - 1]
      if (last) setOnScreen(last.isIntersecting)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])

  return isAnimating({ hidden, onScreen, reduced })
}
