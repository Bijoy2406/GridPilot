import type { PlanResponse } from '../api/client'
import { useBacktestDays } from '../backtest/data'
import type { BacktestData } from '../backtest/data'

/**
 * The backtest's settled numbers for the day shown, when there are any: the baseline comparison is only defined
 * for 2024 days solved at w = 0, 0.5 or 1. The data is cached per weight, so calling this twice costs nothing.
 */
export function useSameDay(plan: PlanResponse, source: BacktestData, selectedDate: string) {
  const outside = selectedDate < '2024-01-01' || selectedDate > '2024-12-31'
  const current = plan.date === selectedDate
  const supported = [0, 0.5, 1].includes(plan.weight)
  const result = useBacktestDays(source, !outside && supported && current ? plan.weight : null)
  const day = result?.ok && Array.isArray(result.data.days) ? result.data.days.find((row) => row.date === selectedDate) : undefined
  const explanation = outside ? 'Date outside the backtest.' : !current ? `Waiting for the solved plan for ${selectedDate}.` : !supported ? 'Set the balance to Cleanest, Balanced (50% cost) or Cheapest to compare this day.' : null
  return { outside, current, supported, result, day, explanation }
}
