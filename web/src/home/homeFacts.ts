import type { PlanResponse } from '../api/client'
import { baselines } from '../backtest/data'
import type { Report } from '../backtest/data'
import { campusSlotState, slotCount } from '../campus/campusState'
import { outageBlocks, outageLabel } from '../campus/timeline'
import { formatBdt, formatHours, formatKg, formatPercent } from '../formatting'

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
  yearCostVsBaseline: ComparisonFact[]
  yearCo2VsBaseline: ComparisonFact[]
  backtestPeriod: string | null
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
  const summary = report.summary.by_weight[String(report.headline.weight)]
  if (!summary) return []
  const facts: ComparisonFact[] = []
  for (const key of baselines) {
    const saved = summary.vs[key]?.[field]
    if (saved === null || saved === undefined) continue
    facts.push(comparisonFact(report.headline.baseline_names[key] ?? key, saved))
  }
  return facts
}

function poweredAt(plan: PlanResponse, slot: number, mode: 'plan' | 'grid-only') {
  return campusSlotState(plan, slot, mode).buildings.filter((b) => b.powered).length
}

export function homeFacts(plan: PlanResponse | null, backtest: Report | null, dayLabel: string): HomeFacts | null {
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
    yearCostVsBaseline: comparisons(backtest, 'cost_saved_pct'),
    yearCo2VsBaseline: comparisons(backtest, 'co2_saved_pct'),
    backtestPeriod: backtest ? `${backtest.config.first_day} to ${backtest.config.last_day}` : null,
  }
}
