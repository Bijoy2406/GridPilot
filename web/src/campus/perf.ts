import type { Quality } from './scene/geometry'

// Pure decisions for the campus view's cost on phones: which quality tier to use and when to animate.

export interface DeviceHints { narrow: boolean; cores?: number; memoryGb?: number }

/** 'low' on a phone-width screen, a 4-core-or-fewer CPU, or 4 GB-or-less memory (when the browser says). */
export function chooseQuality({ narrow, cores, memoryGb }: DeviceHints): Quality {
  if (narrow) return 'low'
  if (cores !== undefined && cores <= 4) return 'low'
  if (memoryGb !== undefined && memoryGb <= 4) return 'low'
  return 'high'
}

interface WindowLike { matchMedia?: (query: string) => { matches: boolean } }
interface NavigatorLike { hardwareConcurrency?: number; deviceMemory?: number }

export function detectQuality(
  win: WindowLike | undefined = typeof window === 'undefined' ? undefined : window,
  nav: NavigatorLike | undefined = typeof navigator === 'undefined' ? undefined : navigator,
): Quality {
  return chooseQuality({
    narrow: win?.matchMedia?.('(max-width: 640px)').matches ?? false,
    cores: nav?.hardwareConcurrency || undefined,
    memoryGb: nav?.deviceMemory || undefined,
  })
}

/** All animation (flows, auto-rotate) stops when the tab is hidden, the canvas is off-screen or motion is reduced. */
export function isAnimating({ hidden, onScreen, reduced }: { hidden: boolean; onScreen: boolean; reduced: boolean }) {
  return !hidden && onScreen && !reduced
}

/** Minimum milliseconds between animated flow frames: ~30 fps on low quality, unlimited on high. */
export function flowInterval(quality: Quality): number {
  return quality === 'low' ? 1000 / 30 : 0
}

/** How long to wait before requesting the next frame so frames are at least `interval` ms apart. */
export function nextFrameDelay(now: number, last: number, interval: number): number {
  return Math.max(0, Math.ceil(last + interval - now))
}
