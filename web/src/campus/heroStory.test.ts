import { describe, expect, it } from 'vitest'
import type { PlanResponse } from '../api/client'
import { planFixture } from '../test/fixtures'
import { campusSlotState } from './campusState'
import { heroStory, NEUTRAL_CAPTION } from './heroStory'

function planWith(outageSlots: number[], battery = 90, generator = 30): PlanResponse {
  const base = planFixture()
  const fill = (v: number) => Array<number>(96).fill(v)
  const schedule = {
    ...base.plan.schedule,
    base_load_kw: fill(100), hvac_kw: fill(20), ev_charge_kw: fill(0), grid_import_kw: fill(120),
    solar_used_kw: fill(0), battery_discharge_kw: fill(0), generator_kw: fill(0),
  }
  const outage = Array<boolean>(96).fill(false)
  for (const i of outageSlots) {
    outage[i] = true
    schedule.grid_import_kw[i] = 0
    schedule.battery_discharge_kw[i] = battery
    schedule.generator_kw[i] = generator
  }
  return { ...base, plan: { ...base.plan, schedule }, signals: { ...base.signals, outage } }
}

describe('heroStory', () => {
  it('has three steps for a plan with an outage: lit day, grid-only dark, plan lit', () => {
    const plan = planWith([72, 73, 74])
    const steps = heroStory(plan)
    expect(steps.map((s) => [s.slot, s.mode])).toEqual([[48, 'plan'], [72, 'grid-only'], [72, 'plan']])
    expect(steps[1].caption).toBe('Grid outage — without Gridpilot AI')
  })

  it('uses real powered counts from campusSlotState in the last caption', () => {
    const plan = planWith([72])
    const steps = heroStory(plan)
    const lit = campusSlotState(plan, 72, 'plan').buildings.filter((b) => b.powered).length
    const dark = campusSlotState(plan, 72, 'grid-only').buildings.filter((b) => b.powered).length
    expect(dark).toBe(0)
    expect(lit).toBe(16)
    expect(steps[2].caption).toBe('With Gridpilot AI: battery and generator keep 16 of 16 buildings powered')
  })

  it('names only the sources the plan actually uses', () => {
    expect(heroStory(planWith([72], 90, 0))[2].caption).toBe('With Gridpilot AI: battery keeps 16 of 16 buildings powered')
    expect(heroStory(planWith([72], 0, 30))[2].caption).toBe('With Gridpilot AI: generator keeps 16 of 16 buildings powered')
  })

  it('reports a lower count when the plan cannot supply the outage', () => {
    const plan = planWith([72], 0, 0)
    const caption = heroStory(plan)[2].caption
    const lit = campusSlotState(plan, 72, 'plan').buildings.filter((b) => b.powered).length
    expect(lit).toBeLessThan(16)
    expect(caption).toContain(`${lit} of 16 buildings powered`)
  })

  it('picks the first outage slot', () => {
    expect(heroStory(planWith([80, 20, 21]))[1].slot).toBe(20)
  })

  it('has one neutral step when the plan has no outage', () => {
    const steps = heroStory(planWith([]))
    expect(steps).toEqual([{ slot: 48, mode: 'plan', caption: NEUTRAL_CAPTION, outage: false }])
  })

  it('has one neutral slot-less step for a null plan', () => {
    expect(heroStory(null)).toEqual([{ slot: null, mode: 'plan', caption: NEUTRAL_CAPTION, outage: false }])
  })
})
