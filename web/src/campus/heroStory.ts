import type { PlanResponse } from '../api/client'
import { campusSlotState, type CampusMode } from './campusState'
import { poweredCount } from './status'
import { initialSlot } from './timeline'

/** One frame of the landing-page story. `slot` is null when there is no plan (neutral scene). */
export interface HeroStep { slot: number | null; mode: CampusMode; caption: string; outage: boolean }

export const NEUTRAL_CAPTION = "Gridpilot AI's planner schedules solar, battery, grid and generator for a campus-scale site"
export const DARK_CAPTION = 'Grid outage — without Gridpilot AI'

function sourcesText(plan: PlanResponse, slot: number): string {
  const s = plan.plan.schedule
  const used = [
    s.battery_discharge_kw[slot] > 0 && 'battery',
    s.generator_kw[slot] > 0 && 'generator',
  ].filter(Boolean) as string[]
  return used.length ? `${used.join(' and ')} keep${used.length === 1 ? 's' : ''}` : 'the plan keeps'
}

/**
 * The hero's scripted loop: (1) daytime on the plan, (2) the plan's first outage slot with grid only (dark),
 * (3) the same slot on the plan (lit by battery/generator, with the real powered count). A plan with no outage
 * or no plan at all gives a single neutral step.
 */
export function heroStory(plan: PlanResponse | null): HeroStep[] {
  if (!plan) return [{ slot: null, mode: 'plan', caption: NEUTRAL_CAPTION, outage: false }]
  const day = initialSlot(plan.plan.schedule.base_load_kw.length)
  const first = plan.signals.outage.findIndex((o) => o === true)
  if (first < 0 || first >= plan.plan.schedule.base_load_kw.length) {
    return [{ slot: day, mode: 'plan', caption: NEUTRAL_CAPTION, outage: false }]
  }
  const lit = campusSlotState(plan, first, 'plan')
  const caption = `With Gridpilot AI: ${sourcesText(plan, first)} ${poweredCount(lit)} of ${lit.buildings.length} buildings powered`
  return [
    { slot: day, mode: 'plan', caption: NEUTRAL_CAPTION, outage: false },
    { slot: first, mode: 'grid-only', caption: DARK_CAPTION, outage: true },
    { slot: first, mode: 'plan', caption, outage: true },
  ]
}
