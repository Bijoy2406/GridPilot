import { describe, expect, it } from 'vitest'
import { kpiDeltas } from './kpiDeltas'

const names = { baseline_solar_first: 'solar-first rule', baseline_time_of_use: 'time-of-use rule' }
const point = (cost: number | null, co2: number | null) => ({ adjusted_cost_bdt: cost, adjusted_co2_kg: co2 })
const day = (optimiser: ReturnType<typeof point>, base: ReturnType<typeof point>) =>
  ({ included: true, methods: { optimiser, baseline_solar_first: base, baseline_time_of_use: base } })

describe('kpiDeltas', () => {
  it('says how much cheaper the plan is than the simple rule, from the backtest\'s own pair of numbers', () => {
    const { cost } = kpiDeltas(day(point(90, 100), point(100, 100)), names)
    expect(cost).toEqual({ text: '10.0% lower', versus: 'vs solar-first rule (settled)', tone: 'good', direction: 'down' })
  })

  it('shows a higher cost as bad, never hiding it', () => {
    expect(kpiDeltas(day(point(110, 100), point(100, 100)), names).cost)
      .toEqual({ text: '10.0% higher', versus: 'vs solar-first rule (settled)', tone: 'bad', direction: 'up' })
  })

  it('calls a tiny difference "about the same"', () => {
    expect(kpiDeltas(day(point(99.99, 100), point(100, 100)), names).cost)
      .toEqual({ text: 'About the same', versus: 'vs solar-first rule (settled)', tone: 'neutral', direction: 'flat' })
  })

  it('compares CO2 the same way', () => {
    expect(kpiDeltas(day(point(100, 95), point(100, 100)), names).co2)
      .toEqual({ text: '5.0% lower', versus: 'vs solar-first rule (settled)', tone: 'good', direction: 'down' })
  })

  it('gives no change when a number is missing, the baseline is zero, or the day has no comparison', () => {
    expect(kpiDeltas(day(point(null, 95), point(100, null)), names)).toEqual({})
    expect(kpiDeltas(day(point(10, 10), point(0, 0)), names)).toEqual({})
    expect(kpiDeltas(undefined, names)).toEqual({})
    expect(kpiDeltas({ included: false, methods: {} }, names)).toEqual({})
  })
})
