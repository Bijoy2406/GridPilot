import { describe, expect, it } from 'vitest'
import { planFixture } from '../test/fixtures'
import { campusSlotState } from './campusState'
import type { CampusSlotState } from './campusState'
import {
  KEY_SLOT_MS, PLAY_DURATION_MS, QUIET_SLOT_MS, announcement, keyMoment, slotDelayMs, initialSlot, nextSlot, outageBlocks, outageLabel, playIntervalMs,
} from './timeline'

describe('campus timeline helpers', () => {
  it('plays a 96-slot day in about 16 s, within the 12-20 s window', () => {
    expect(PLAY_DURATION_MS).toBeGreaterThanOrEqual(12000)
    expect(PLAY_DURATION_MS).toBeLessThanOrEqual(20000)
    expect(playIntervalMs(96)).toBeCloseTo(PLAY_DURATION_MS / 96)
    expect(96 * playIntervalMs(96)).toBeCloseTo(PLAY_DURATION_MS)
    expect(playIntervalMs(4)).toBe(PLAY_DURATION_MS / 4)
    expect(playIntervalMs(0)).toBe(PLAY_DURATION_MS)
  })

  it('steps to the next slot and stops at the end of the day', () => {
    expect(nextSlot(0, 96)).toBe(1)
    expect(nextSlot(94, 96)).toBe(95)
    expect(nextSlot(95, 96)).toBeNull()
  })

  it('starts at midday', () => {
    expect(initialSlot(96)).toBe(48)
    expect(initialSlot(1)).toBe(0)
    expect(initialSlot(0)).toBe(0)
  })

  it('groups outage flags into contiguous blocks (end exclusive)', () => {
    const flags = Array<boolean>(10).fill(false)
    ;[2, 3, 4, 8, 9].forEach((i) => { flags[i] = true })
    expect(outageBlocks(flags)).toEqual([{ start: 2, end: 5 }, { start: 8, end: 10 }])
    expect(outageBlocks([])).toEqual([])
    expect(outageBlocks([true])).toEqual([{ start: 0, end: 1 }])
  })

  it('labels an outage block with clock times', () => {
    const plan = planFixture()
    expect(outageLabel(plan, { start: 72, end: 80 })).toBe('18:00–20:00')
  })

  it('announces time, mode, outage and powered buildings', () => {
    const base = planFixture()
    const outage = [...base.signals.outage]
    outage[72] = true
    const plan = { ...base, signals: { ...base.signals, outage } }
    expect(announcement(campusSlotState(plan, 48, 'plan'))).toBe('12:00, with Gridpilot AI plan: 16 of 16 buildings powered.')
    expect(announcement(campusSlotState(plan, 72, 'grid-only')))
      .toBe('18:00, grid outage, without Gridpilot AI (grid only): 0 of 16 buildings powered.')
  })
})

describe('playback pacing', () => {
  const st = (over: Partial<CampusSlotState>) => ({
    slot: 0, time: '00:00', outage: false, mode: 'plan', siteDemandKw: 100, evChargeKw: 0, batterySocKwh: 0,
    daylight: 0, buildings: [], siteSupply: { grid: 100, solar: 0, battery: 0, generator: 0 }, ...over,
  }) as CampusSlotState
  const grid = st({})
  const battery = st({ siteSupply: { grid: 100, solar: 0, battery: 20, generator: 0 } })
  const out = st({ outage: true, siteSupply: { grid: 0, solar: 0, battery: 90, generator: 30 } })

  it('marks the outage and the slots where a source switches as key moments', () => {
    const day = [grid, grid, battery, battery, battery, out, grid, grid]
    expect(keyMoment(day, 0)).toBeNull()
    expect(keyMoment(day, 2)).toBe('battery starts')
    expect(keyMoment(day, 3)).toBe('battery starts') // the slot after a switch stays slow too
    expect(keyMoment(day, 4)).toBeNull()
    expect(keyMoment(day, 5)).toBe('grid outage')
    expect(keyMoment(day, 6)).toBe('grid starts')
    expect(keyMoment(day, 99)).toBeNull()
  })
  it('keeps key moments on screen longer, scaled by the speed', () => {
    const day = [grid, grid, out]
    expect(slotDelayMs(day, 1)).toBe(QUIET_SLOT_MS)
    expect(slotDelayMs(day, 2)).toBe(KEY_SLOT_MS)
    expect(slotDelayMs(day, 2, 0.5)).toBe(KEY_SLOT_MS * 2)
    expect(slotDelayMs(day, 1, 2)).toBe(QUIET_SLOT_MS / 2)
    expect(KEY_SLOT_MS).toBeGreaterThanOrEqual(4 * QUIET_SLOT_MS)
  })
})
