import type { PlanResponse } from '../api/client'
import { slotTimeLabel } from '../chart/scheduleData'
import type { CampusMode, CampusSlotState, PowerSource } from './campusState'
import { poweredCount } from './status'

/** "Play the day" runs the whole plan in this long, whatever the slot count (the old even pace; still used by
 * playIntervalMs). Playback now slows down at key moments instead: see slotDelayMs. */
export const PLAY_DURATION_MS = 16000

/** Milliseconds a quiet 15-minute slot stays on screen at 1x. */
export const QUIET_SLOT_MS = 250
/** Milliseconds a key slot (grid outage, a source switching on or off) stays on screen at 1x. */
export const KEY_SLOT_MS = 1200
/** Playback speeds offered by the speed button: 0.5x is slower, 2x faster. */
export const SPEEDS = [0.5, 1, 2] as const
export type Speed = (typeof SPEEDS)[number]

const SWITCHING: readonly PowerSource[] = ['grid', 'battery', 'generator']
const SOURCE_NAME: Record<PowerSource, string> = { grid: 'grid', solar: 'solar', battery: 'battery', generator: 'generator' }

/**
 * Why a slot is worth slowing down for, or null for a quiet slot: the grid is out, or the grid, battery or
 * generator starts or stops in this slot (or did in the slot before, so the change stays readable).
 */
export function keyMoment(states: readonly CampusSlotState[], slot: number): string | null {
  const s = states[slot]
  if (!s) return null
  if (s.outage) return 'grid outage'
  for (const i of [slot, slot - 1]) {
    const now = states[i]
    const before = states[i - 1]
    if (!now || !before) continue
    for (const src of SWITCHING) {
      const on = now.siteSupply[src] > 0
      if (on !== before.siteSupply[src] > 0) return `${SOURCE_NAME[src]} ${on ? 'starts' : 'stops'}`
    }
  }
  return null
}

/** How long a slot stays on screen while playing: slow for key moments, quick otherwise, scaled by the speed. */
export function slotDelayMs(states: readonly CampusSlotState[], slot: number, speed: Speed = 1): number {
  return (keyMoment(states, slot) ? KEY_SLOT_MS : QUIET_SLOT_MS) / speed
}

export const MODE_LABEL: Record<CampusMode, string> = {
  'grid-only': 'Without Gridpilot AI (grid only)',
  plan: 'With Gridpilot AI plan',
}

export function playIntervalMs(slots: number, totalMs = PLAY_DURATION_MS): number {
  return slots > 0 ? totalMs / slots : totalMs
}

/** The next slot while playing, or null at the end of the day. */
export function nextSlot(slot: number, count: number): number | null {
  return slot + 1 < count ? slot + 1 : null
}

/** The view opens at midday (slot 48 of 96). */
export function initialSlot(count: number): number {
  return Math.max(0, Math.floor(count / 2))
}

export interface SlotBlock { start: number; end: number }

/** Contiguous runs of true flags; `end` is exclusive. */
export function outageBlocks(flags: readonly boolean[]): SlotBlock[] {
  const blocks: SlotBlock[] = []
  flags.forEach((on, i) => {
    if (!on) return
    const last = blocks[blocks.length - 1]
    if (last && last.end === i) last.end = i + 1
    else blocks.push({ start: i, end: i + 1 })
  })
  return blocks
}

export function outageLabel(plan: PlanResponse, block: SlotBlock): string {
  return `${slotTimeLabel(plan.plan.start, block.start)}–${slotTimeLabel(plan.plan.start, block.end)}`
}

/** Text for the polite live region. */
export function announcement(state: CampusSlotState): string {
  const mode = MODE_LABEL[state.mode]
  const lead = mode.charAt(0).toLowerCase() + mode.slice(1)
  return `${state.time}${state.outage ? ', grid outage' : ''}, ${lead}: `
    + `${poweredCount(state)} of ${state.buildings.length} buildings powered.`
}
