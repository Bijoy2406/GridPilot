import { describe, expect, it } from 'vitest'
import type { PlanResponse } from '../api/client'
import type { Report } from '../backtest/data'
import { baselines } from '../backtest/data'
import { campusSlotState } from '../campus/campusState'
import { formatBdt, formatHours, formatKg } from '../formatting'
import { backtestFixture } from '../test/backtestFixture'
import { planFixture } from '../test/fixtures'
import { formatPeriod, homeFacts, replayYear } from './homeFacts'

const report = () => backtestFixture() as unknown as Report
const withOutage = (slots: number[]): PlanResponse => {
  const base = planFixture()
  const outage = [...base.signals.outage]
  slots.forEach((i) => { outage[i] = true })
  return { ...base, signals: { ...base.signals, outage } }
}

describe('homeFacts', () => {
  it('formats day totals exactly like the dashboard', () => {
    const plan = planFixture()
    const facts = homeFacts(plan, report(), 'Tue 2 Jul 2024')!
    expect(facts.dayLabel).toBe('Tue 2 Jul 2024')
    expect(facts.dayCostBdt).toBe(formatBdt(plan.plan.totals.cost_bdt))
    expect(facts.dayCo2Kg).toBe(formatKg(plan.plan.totals.co2_kg))
    expect(facts.generatorHours).toBe(formatHours(plan.plan.totals.generator_hours))
    expect(facts.dayCostBdt).toBe('152,703')
  })

  it('counts buildings powered during the first outage in both modes', () => {
    const plan = withOutage([72, 73, 74, 75, 76, 77, 78, 79])
    const facts = homeFacts(plan, null, 'day')!
    const total = campusSlotState(plan, 72, 'plan').buildings.length
    expect(facts.outageWindow).toBe('18:00–20:00')
    expect(facts.buildingsPoweredInOutage).toEqual({
      plan: campusSlotState(plan, 72, 'plan').buildings.filter((b) => b.powered).length,
      gridOnly: 0, total,
    })
  })

  it('no outage gives null outage facts', () => {
    const facts = homeFacts(planFixture(), null, 'day')!
    expect(facts.outageWindow).toBeNull()
    expect(facts.buildingsPoweredInOutage).toBeNull()
  })

  it('reports a worse CO2 result as higher', () => {
    const facts = homeFacts(planFixture(), report(), 'day')!
    const solar = facts.yearCo2VsBaseline[0]
    expect(solar.direction).toBe('higher')
    expect(solar.percent).toBe('0.3 %')
    expect(solar.text).toBe('0.3 % higher than the solar-first / charge-on-arrival rule')
    const cost = facts.yearCostVsBaseline
    expect(cost.map((c) => c.direction)).toEqual(['lower', 'lower'])
    expect(cost[0].text).toBe('20.0 % lower than the solar-first / charge-on-arrival rule')
    expect(facts.yearCostVsBaseline).toHaveLength(baselines.length)
    expect(facts.backtestPeriod).toBe('every day of 2024')
    expect(facts.backtestYear).toBe('2024')
  })

  it('reports a result that rounds to 0.0 as the same', () => {
    const r = report()
    r.summary.by_weight['0.5'].vs.baseline_solar_first.co2_saved_pct = 0.04
    const solar = homeFacts(planFixture(), r, 'day')!.yearCo2VsBaseline[0]
    expect(solar.direction).toBe('same')
  })

  it('missing backtest gives empty comparisons', () => {
    const facts = homeFacts(planFixture(), null, 'day')!
    expect(facts.yearCostVsBaseline).toEqual([])
    expect(facts.yearCo2VsBaseline).toEqual([])
    expect(facts.backtestPeriod).toBeNull()
  })

  it('year table uses the weight the home page plan is shown at, not the headline weight', () => {
    const r = report()
    r.headline.weight = 0.9
    expect(homeFacts(planFixture(), r, 'day')!.yearCostVsBaseline).toHaveLength(baselines.length)
  })

  it('formats the replay period in friendly form', () => {
    expect(formatPeriod('2024-01-01', '2024-12-31')).toBe('every day of 2024')
    expect(formatPeriod('2024-03-05', '2024-12-31')).toBe('5 Mar 2024 – 31 Dec 2024')
    expect(formatPeriod('2024-01-01', '2025-06-30')).toBe('1 Jan 2024 – 30 Jun 2025')
    expect(replayYear('2024-01-01', '2024-12-31')).toBe('2024')
    expect(replayYear('2024-01-01', '2025-06-30')).toBe('2024–2025')
  })

  it('null plan gives null', () => {
    expect(homeFacts(null, report(), 'day')).toBeNull()
  })
})
