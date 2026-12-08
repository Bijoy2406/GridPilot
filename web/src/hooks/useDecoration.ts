import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { webglAvailable } from '../campus/webgl'

/** Whether to draw decorative WebGL layers: not on phones (the same breakpoint as the layouts) or without WebGL. */
export function useDecoration(): boolean {
  const [webgl] = useState(webglAvailable)
  const media = useMemo(() => window.matchMedia?.('(max-width: 640px)'), [])
  const subscribe = useCallback((notify: () => void) => {
    media?.addEventListener('change', notify)
    return () => media?.removeEventListener('change', notify)
  }, [media])
  const narrow = useSyncExternalStore(subscribe, () => media?.matches ?? false, () => false)
  return webgl && !narrow
}
