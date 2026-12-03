import { useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { PlanResponse } from '../api/client'
import { createBacktestData } from '../backtest/data'
import type { Report } from '../backtest/data'
import { homeFacts } from './homeFacts'
import type { HomeFacts } from './homeFacts'

/** The plan the dashboard opens with (App.tsx starts its weight state at 0.5). */
export const HOME_WEIGHT = 0.5

export interface HomeData {
  status: 'loading' | 'ready' | 'error'
  plan: PlanResponse | null
  facts: HomeFacts | null
  error: string | null
}

type Loaded = { plan: PlanResponse; dayLabel: string; backtest: Report | null }
type State = { loaded: Loaded | null; error: string | null }

export function useHomeData(): HomeData {
  const backtestData = useMemo(() => createBacktestData(), [])
  const [state, setState] = useState<State>({ loaded: null, error: null })

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const fail = (message: string) => { if (active) setState({ loaded: null, error: message }) }
    void (async () => {
      const daysResult = await api.days(controller.signal)
      if (!active) return
      if (!daysResult.ok) { if (daysResult.error.kind !== 'aborted') fail(daysResult.error.message); return }
      const day = daysResult.data.days.find((d) => d.demo) ?? daysResult.data.days[0]
      if (!day) { fail('No planning days are available.'); return }
      // The backtest report is optional proof: its failure leaves the plan facts intact.
      const [planResult, backtestResult] = await Promise.all([
        api.plan({ date: day.date, w: HOME_WEIGHT }, controller.signal),
        backtestData.report(),
      ])
      if (!active) return
      if (!planResult.ok) { if (planResult.error.kind !== 'aborted') fail(planResult.error.message); return }
      setState({ loaded: { plan: planResult.data, dayLabel: day.label, backtest: backtestResult.ok ? backtestResult.data : null }, error: null })
    })()
    return () => { active = false; controller.abort() }
  }, [backtestData])

  const { loaded, error } = state
  const facts = useMemo(() => (loaded ? homeFacts(loaded.plan, loaded.backtest, loaded.dayLabel) : null), [loaded])
  return { status: error ? 'error' : loaded ? 'ready' : 'loading', plan: loaded?.plan ?? null, facts, error }
}
