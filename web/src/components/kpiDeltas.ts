import { compareDailyCost } from '../backtest/comparison'
import { formatPercent } from '../formatting'

export interface KpiDelta {
  /** "10.0 % lower", or "About the same". */
  text: string
  /** What it is compared with, e.g. "vs solar-first / charge-on-arrival rule". */
  versus: string
  tone: 'good' | 'bad' | 'neutral'
  direction: 'down' | 'up' | 'flat'
}

type Point = { adjusted_cost_bdt?: number | null; adjusted_co2_kg?: number | null } | undefined
interface DayLike { included: boolean; methods: { [key: string]: Point } }

function delta(percent: number | null, versus: string): KpiDelta | null {
  if (percent === null) return null
  if (Math.abs(percent) < 0.05) return { text: 'About the same', versus, tone: 'neutral', direction: 'flat' }
  const lower = percent > 0
  return { text: `${formatPercent(Math.abs(percent))} % ${lower ? 'lower' : 'higher'}`, versus, tone: lower ? 'good' : 'bad', direction: lower ? 'down' : 'up' }
}

/**
 * How the planner's day compares with the simple solar-first rule, from the backtest's own settled numbers for
 * that day (the same pair the same-day table uses, so the two can never disagree). Empty when there is nothing
 * honest to compare.
 */
export function kpiDeltas(day: DayLike | undefined, names: Record<string, string>): { cost?: KpiDelta; co2?: KpiDelta } {
  if (!day?.included) return {}
  const optimiser = day.methods.optimiser
  const base = day.methods.baseline_solar_first
  const versus = `vs ${names.baseline_solar_first ?? 'the simple rule'}`
  const cost = compareDailyCost(base?.adjusted_cost_bdt ?? null, optimiser?.adjusted_cost_bdt ?? null)
  const co2 = compareDailyCost(base?.adjusted_co2_kg ?? null, optimiser?.adjusted_co2_kg ?? null)
  const out: { cost?: KpiDelta; co2?: KpiDelta } = {}
  const c = cost && delta(cost.percent, versus)
  const g = co2 && delta(co2.percent, versus)
  if (c) out.cost = c
  if (g) out.co2 = g
  return out
}
