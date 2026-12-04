import type { PlanResponse } from '../api/client'
import { slotTimeLabel } from '../chart/scheduleData'
import type { CampusMode, CampusSlotState } from './campusState'
import { poweredCount } from './status'

/** "Play the day" runs the whole plan in this long, whatever the slot count. */
export const PLAY_DURATION_MS = 16000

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
