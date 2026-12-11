import { describe, expect, it } from 'vitest'
import { safetyText } from './safetyText'

const reason = (detail: string, kind = 'FAIL') =>
  `RISK ${kind}: check=unsafe_plan; scenario=solar_p10,load_p50; slots=none; shortfall_kwh=0.0; limit=none; at_risk=none; reserve_kwh=0->0; fixable=no; detail=${detail}`

describe('safety text', () => {
  it('shows the Risk detail as a sentence and strips a repeated unsafe heading', () => {
    const result = safetyText([
      reason('NOT SAFE TO EXECUTE: power was unavailable in slots 72-79'),
      reason('planner marked the plan unsafe, a larger reserve cannot fix it: NOT SAFE TO EXECUTE: unmet demand'),
      reason('reserve held.', 'NOTE'),
    ], [], 15, true)
    expect(result.visible).toEqual([
      'Power was unavailable between 18:00 and 20:00.',
      'Planner marked the plan unsafe, a larger reserve cannot fix it: unmet demand.',
      'Reserve held.',
    ])
  })

  it('formats single slots, ranges, and slot lists using the specified slot length', () => {
    const result = safetyText([], [
      '67.3 kWh of demand cannot be served in slots 72',
      'Fixed slot 74 at 18:30 (generator_kw=0 kW): demand remains unserved.',
      'Demand was unserved in slots 92-95 and in slots 72-79, 84',
    ], 15, true)
    expect(result.visible).toEqual([
      '67.3 kWh of demand cannot be served at 18:00',
      'Fixed slot at 18:30 (generator_kw=0 kW): demand remains unserved.',
      'Demand was unserved between 23:00 and 24:00 and between 18:00 and 20:00 and at 21:00',
    ])
    expect(safetyText([reason('shortfall in slots 36-39')], [], 30, true).visible)
      .toEqual(['Shortfall between 18:00 and 20:00.'])
  })

  it('shows the Risk reason and quantitative facts, folding the remaining original notes', () => {
    const detail = 'this day has no schedule that meets every hard constraint, the schedule shown is diagnostic only and does not balance supply and demand'
    const shortfall = '67.3 kWh of demand cannot be served in slots 72'
    const fixed = 'Fixed slot 72 at 18:00 (generator_kw=0 kW): 269.0 kW of demand remains unserved with all permitted supply and battery SoC limits.'
    const modelNote = 'EV slots 72-95 are an evening plug-in window.'
    const fallback = 'Note: the forecast for this day is a fallback (sample data).'
    const overflow = '1.0 kWh of demand cannot be served in slots 73'
    expect(safetyText([reason(`planner marked the plan unsafe, a larger reserve cannot fix it: NOT SAFE TO EXECUTE: ${detail}`)], [
      modelNote, `NOT SAFE TO EXECUTE: ${detail.toUpperCase().replace(',', ';')}.`, shortfall, fixed,
      fallback, overflow,
    ], 15, true)).toEqual({
      reasonCount: 1,
      visible: [
        `Planner marked the plan unsafe, a larger reserve cannot fix it: ${detail}.`,
        '67.3 kWh of demand cannot be served at 18:00',
        'Fixed slot at 18:00 (generator_kw=0 kW): 269.0 kW of demand remains unserved with all permitted supply and battery SoC limits.',
      ],
      folded: [modelNote, fallback, overflow],
    })
  })

  it('deduplicates across the summary and notes and preserves unmatched reasons', () => {
    const unmatched = 'RISK FAIL: not in the structured format'
    const shortfall = '67.3 kWh of demand cannot be served in slots 72'
    const generic = 'WARNING: this plan is NOT SAFE TO EXECUTE. The planner found no schedule that meets every hard constraint; the schedule shown is diagnostic only and must not be run.'
    expect(safetyText([reason(shortfall), reason(shortfall), unmatched], [
      generic, reason(shortfall), shortfall, unmatched, 'Generator is off.', 'Generator is off.',
    ], 15, true)).toEqual({
      reasonCount: 2,
      visible: ['67.3 kWh of demand cannot be served at 18:00.', unmatched],
      folded: [generic, 'Generator is off.'],
    })
  })

  it('drops dangling colons only when another line contains the same text', () => {
    expect(safetyText([], [
      'Risk check still failing after 0 re-plans:',
      'Fixed decisions:',
      'FIXED DECISIONS: The generator must stay off.',
      'The generator must stay off.',
    ], 15, true).folded).toEqual([
      'Risk check still failing after 0 re-plans:',
      'FIXED DECISIONS: The generator must stay off.',
    ])
  })

  it('keeps overflow Risk reasons available in the notes', () => {
    expect(safetyText(['One.', 'Two.', 'Three.', 'Four.'], [], 15, true)).toEqual({
      reasonCount: 4,
      visible: ['One.', 'Two.', 'Three.'],
      folded: ['Four.'],
    })
  })

  it('leaves safe-plan fallback notes visible', () => {
    const notes = ['Forecast fallback used.', 'Signal fallback used.']
    expect(safetyText([], notes, 15, false)).toEqual({ reasonCount: 0, visible: notes, folded: [] })
  })
})
