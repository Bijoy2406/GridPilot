import { useEffect, useState } from 'react'
import { SPLASH_DONE, splashDone } from '../splash'

/** True once the intro splash has left the screen; falls back to true after 4 s so nothing waits forever. */
export function useSplashDone(): boolean {
  const [done, setDone] = useState(splashDone)
  useEffect(() => {
    if (done) return undefined
    const finish = () => setDone(true)
    window.addEventListener(SPLASH_DONE, finish)
    const fallback = window.setTimeout(finish, 4000)
    if (splashDone()) finish()
    return () => { window.removeEventListener(SPLASH_DONE, finish); window.clearTimeout(fallback) }
  }, [done])
  return done
}
