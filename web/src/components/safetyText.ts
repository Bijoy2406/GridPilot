import type { PlanResponse } from '../api/client'

const DEFAULT_SLOT_MINUTES = 15
// Same field order and delimiters as risk.reasons.format_reason. Detail is always last.
const riskReason = /^RISK (?:FAIL|NOTE): check=[^;]*; scenario=[^;]*; slots=[^;]*; shortfall_kwh=[^;]*; limit=[^;]*; at_risk=[^;]*; reserve_kwh=[^;]*; fixable=[^;]*; detail=(.+)$/
const unsafePrefix = /\bNOT SAFE TO EXECUTE:\s*/g
const unservedDemand = /\b(?:cannot be served|unserved)\b/i

export function planSlotMinutes(plan: PlanResponse): number {
  for (const data of [plan.plan.schedule, plan.assets]) {
    if ('slot_minutes' in data && typeof data.slot_minutes === 'number' && Number.isInteger(data.slot_minutes) && data.slot_minutes > 0) {
      return data.slot_minutes
    }
  }
  return DEFAULT_SLOT_MINUTES
}

function siteTime(slot: number, slotMinutes: number): string {
  const minutes = slot * slotMinutes
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function replaceSlots(text: string, slotMinutes: number): string {
  // Fixed-decision notes already include the clock time beside the slot index.
  return text.replace(/\bslot (\d+) at (\d{2}:\d{2})\b/gi, (match, index: string, time: string) =>
    siteTime(Number(index), slotMinutes) === time ? `slot at ${time}` : match,
  ).replace(/\b(in |at )?(?:slots (\d+(?:-\d+)?(?:,\s*\d+(?:-\d+)?)*)|slot (\d+))\b/gi,
    (_match, preposition: string | undefined, slots: string | undefined, slot: string) =>
      (slots ?? slot).split(/,\s*/).map(range => {
        const [first, last] = range.split('-').map(Number)
        const start = siteTime(first, slotMinutes)
        return last === undefined
          ? `${preposition ? 'at ' : ''}${start}`
          : `between ${start} and ${siteTime(last + 1, slotMinutes)}`
      }).join(' and '),
  )
}

function capitalise(text: string): string {
  return text.replace(/^\p{L}/u, letter => letter.toUpperCase())
}

function reasonText(line: string, slotMinutes: number): string | undefined {
  const detail = line.match(riskReason)?.[1].replace(unsafePrefix, '').trim()
  if (!detail) return undefined
  return `${capitalise(replaceSlots(detail, slotMinutes)).replace(/[.!?]+$/, '')}.`
}

function comparisonText(text: string): string {
  // Keep times and decimal amounts intact when normalising sentence punctuation.
  return text.toLowerCase().replace(/[;,]|[.:](?!\d)/g, ' ').replace(/\s+/g, ' ').trim()
}

function containsLine(text: string, line: string): boolean {
  return ` ${text} `.includes(` ${line} `)
}

export function safetyText(reasons: string[], banners: string[], slotMinutes: number, unsafe: boolean) {
  const lines = [
    ...reasons.map(raw => ({ raw, text: reasonText(raw, slotMinutes) ?? raw, kind: 'reason' })),
    ...banners.map(raw => {
      const banner = unsafe ? raw.replace(/^NOT SAFE TO EXECUTE:\s*/, '') : raw
      const text = reasonText(raw, slotMinutes) ?? replaceSlots(banner, slotMinutes)
      return { raw, text, kind: unservedDemand.test(text) ? 'shortfall' : 'note' }
    }),
  ].map(line => ({ ...line, key: comparisonText(line.text), dangling: line.raw.trimEnd().endsWith(':') }))

  // Check Risk reasons and shortfalls before other notes for unsafe plans.
  const priority = unsafe
    ? [...lines.filter(line => line.kind !== 'note'), ...lines.filter(line => line.kind === 'note')]
    : lines
  const shown: typeof lines = []
  for (const line of priority) {
    if (line.dangling && lines.some(other => other !== line && (!other.dangling || other.key !== line.key)
      && containsLine(other.key, line.key))) continue
    if (shown.some(other => containsLine(other.key, line.key))) continue
    shown.push(line)
  }

  const summary = unsafe ? shown.filter(line => line.kind !== 'note').slice(0, 3) : shown
  return {
    reasonCount: shown.filter(line => line.kind === 'reason').length,
    visible: summary.map(line => line.text),
    folded: lines.filter(line => shown.includes(line) && !summary.includes(line))
      .map(line => line.kind === 'reason' ? line.text : line.raw),
  }
}
