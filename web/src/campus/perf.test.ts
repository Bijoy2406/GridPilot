import { describe, expect, it, vi } from 'vitest'
import { chooseQuality, detectQuality, flowInterval, isAnimating, nextFrameDelay } from './perf'

describe('chooseQuality', () => {
  it('is high on a wide, strong device', () => {
    expect(chooseQuality({ narrow: false, cores: 8, memoryGb: 8 })).toBe('high')
    expect(chooseQuality({ narrow: false })).toBe('high') // hints unavailable
  })
  it('is low on a narrow screen, few cores or little memory', () => {
    expect(chooseQuality({ narrow: true, cores: 8, memoryGb: 8 })).toBe('low')
    expect(chooseQuality({ narrow: false, cores: 4 })).toBe('low')
    expect(chooseQuality({ narrow: false, cores: 2, memoryGb: 8 })).toBe('low')
    expect(chooseQuality({ narrow: false, cores: 8, memoryGb: 4 })).toBe('low')
    expect(chooseQuality({ narrow: false, cores: 8, memoryGb: 0.5 })).toBe('low')
  })
  it('treats the boundaries as the brief says (<= 4)', () => {
    expect(chooseQuality({ narrow: false, cores: 5, memoryGb: 8 })).toBe('high')
    expect(chooseQuality({ narrow: false, cores: 6, memoryGb: 5 })).toBe('high')
  })
})

describe('detectQuality', () => {
  const win = (narrow: boolean) => ({ matchMedia: (q: string) => ({ matches: narrow && q.includes('640px') }) })
  it('reads the 640px media query and the navigator hints', () => {
    expect(detectQuality(win(true), { hardwareConcurrency: 8 })).toBe('low')
    expect(detectQuality(win(false), { hardwareConcurrency: 8, deviceMemory: 8 })).toBe('high')
    expect(detectQuality(win(false), { hardwareConcurrency: 4 })).toBe('low')
    expect(detectQuality(win(false), { hardwareConcurrency: 8, deviceMemory: 2 })).toBe('low')
  })
  it('survives a missing matchMedia or navigator', () => {
    expect(detectQuality({}, {})).toBe('high')
  })
  it('reads the real window and navigator when none are passed', () => {
    // Passing undefined selects the defaults, so the result would otherwise depend on the machine's CPU count.
    vi.stubGlobal('navigator', { hardwareConcurrency: 8, deviceMemory: 8 })
    expect(detectQuality()).toBe('high')
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 })
    expect(detectQuality()).toBe('low')
  })
})

describe('isAnimating', () => {
  it('runs only when visible, on screen and motion is allowed', () => {
    expect(isAnimating({ hidden: false, onScreen: true, reduced: false })).toBe(true)
    expect(isAnimating({ hidden: true, onScreen: true, reduced: false })).toBe(false)
    expect(isAnimating({ hidden: false, onScreen: false, reduced: false })).toBe(false)
    expect(isAnimating({ hidden: false, onScreen: true, reduced: true })).toBe(false)
  })
})

describe('frame throttle', () => {
  it('uses ~30 fps for low quality and no limit for high', () => {
    expect(flowInterval('low')).toBeCloseTo(1000 / 30)
    expect(flowInterval('high')).toBe(0)
  })
  it('waits out the remainder of the interval, never negative', () => {
    expect(nextFrameDelay(1000, 990, 33)).toBe(23)
    expect(nextFrameDelay(1000, 960, 33)).toBe(0)
    expect(nextFrameDelay(1000, 1000, 0)).toBe(0)
  })
})
