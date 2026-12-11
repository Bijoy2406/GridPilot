import type { PlanResponse } from '../api/client'
import { baselines } from '../backtest/data'
import type { Report } from '../backtest/data'
import { campusSlotState, slotCount } from '../campus/campusState'
import { outageBlocks, outageLabel } from '../campus/timeline'
import type { kpiDeltas } from '../components/kpiDeltas'
import { formatBdt, formatHours, formatKg, formatPercent } from '../formatting'
import { HOME_WEIGHT } from './homeWeight'

export interface ComparisonFact {
  baseline: string
  percent: string
  direction: 'lower' | 'higher' | 'same'
  text: string
}

export interface HomeFacts {
  dayLabel: string
  outageWindow: string | null
  buildingsPoweredInOutage: { plan: number; gridOnly: number; total: number } | null
  dayCostBdt: string
  dayCo2Kg: string
  generatorHours: string
  dayDeltas: ReturnType<typeof kpiDeltas>
  yearCostVsBaseline: ComparisonFact[]
  yearCo2VsBaseline: ComparisonFact[]
  /** Friendly period, e.g. "every day of 2024" or "1 Jan 2024 – 31 Dec 2024". */
  backtestPeriod: string | null
  /** Year (or year range) of the replay, e.g. "2024". */
  backtestYear: string | null
}

/** `saved` is the backend's "saved vs baseline" percent: positive = lower than the baseline. */
function comparisonFact(baseline: string, saved: number): ComparisonFact {
  const magnitude = formatPercent(Math.abs(saved))
  const percent = `${magnitude} %`
  // Same rounding as the dashboard: a result that displays as 0.0 is "the same", never better or worse.
  if (magnitude === '0.0') return { baseline, percent, direction: 'same', text: `about the same as the ${baseline}` }
  const direction = saved > 0 ? 'lower' : 'higher'
  return { baseline, percent, direction, text: `${percent} ${direction} than the ${baseline}` }
}

function comparisons(report: Report | null, field: 'cost_saved_pct' | 'co2_saved_pct'): ComparisonFact[] {
  if (!report) return []
  const summary = report.summary.by_weight[String(HOME_WEIGHT)]
  if (!summary) return []
  const facts: ComparisonFact[] = []
  for (const key of baselines) {
    const saved = summary.vs[key]?.[field]
    if (saved === null || saved === undefined) continue
    facts.push(comparisonFact(report.headline.baseline_names[key] ?? key, saved))
  }
  return facts
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parts(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null
}

/** Year of the replay: "2024", or "2024–2025" when it spans several years. */
export function replayYear(first: string, last: string): string | null {
  const a = parts(first)
  const b = parts(last)
  if (!a || !b) return null
  return a.year === b.year ? String(a.year) : `${a.year}–${b.year}`
}

/** Friendly period: "every day of 2024" for a full calendar year, otherwise "1 Jan 2024 – 31 Dec 2024". */
export function formatPeriod(first: string, last: string): string {
  const a = parts(first)
  const b = parts(last)
  if (!a || !b) return `${first} to ${last}`
  if (a.year === b.year && a.month === 1 && a.day === 1 && b.month === 12 && b.day === 31) return `every day of ${a.year}`
  const label = (p: NonNullable<typeof a>) => `${p.day} ${MONTHS[p.month - 1]} ${p.year}`
  return `${label(a)} – ${label(b)}`
}

function poweredAt(plan: PlanResponse, slot: number, mode: 'plan' | 'grid-only') {
  return campusSlotState(plan, slot, mode).buildings.filter((b) => b.powered).length
}

export function homeFacts(
  plan: PlanResponse | null, backtest: Report | null, dayLabel: string, dayDeltas: HomeFacts['dayDeltas'] = {},
): HomeFacts | null {
  if (!plan) return null
  const blocks = outageBlocks(plan.signals.outage.slice(0, slotCount(plan)))
  const first = blocks[0]
  const totals = plan.plan.totals
  return {
    dayLabel,
    outageWindow: blocks.length ? blocks.map((block) => outageLabel(plan, block)).join(', ') : null,
    buildingsPoweredInOutage: first ? {
      plan: poweredAt(plan, first.start, 'plan'),
      gridOnly: poweredAt(plan, first.start, 'grid-only'),
      total: campusSlotState(plan, first.start, 'plan').buildings.length,
    } : null,
    dayCostBdt: formatBdt(totals.cost_bdt),
    dayCo2Kg: formatKg(totals.co2_kg),
    generatorHours: formatHours(totals.generator_hours),
    dayDeltas,
    yearCostVsBaseline: comparisons(backtest, 'cost_saved_pct'),
    yearCo2VsBaseline: comparisons(backtest, 'co2_saved_pct'),
    backtestPeriod: backtest ? formatPeriod(backtest.config.first_day, backtest.config.last_day) : null,
    backtestYear: backtest ? replayYear(backtest.config.first_day, backtest.config.last_day) : null,
  }
}
