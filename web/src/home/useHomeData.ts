import { useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import type { PlanResponse } from '../api/client'
import { createBacktestData } from '../backtest/data'
import type { Report } from '../backtest/data'
import { kpiDeltas } from '../components/kpiDeltas'
import { homeFacts } from './homeFacts'
import { HOME_WEIGHT } from './homeWeight'
import type { HomeFacts } from './homeFacts'

export { HOME_WEIGHT }

export interface HomeData {
  status: 'loading' | 'ready' | 'error'
  plan: PlanResponse | null
  facts: HomeFacts | null
  error: string | null
}

const dateLabel = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })

type Loaded = { plan: PlanResponse; dayLabel: string; backtest: Report | null; dayDeltas: HomeFacts['dayDeltas'] }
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
      // Both replay results are optional proof; the plan can still supply its own totals.
      const [planResult, backtestResult, dailyResult] = await Promise.all([
        api.plan({ date: day.date, w: HOME_WEIGHT }, controller.signal),
        backtestData.report(),
        backtestData.days(HOME_WEIGHT),
      ])
      if (!active) return
      if (!planResult.ok) { if (planResult.error.kind !== 'aborted') fail(planResult.error.message); return }
      const daily = dailyResult.ok ? dailyResult.data : null
      const dayDeltas = daily ? kpiDeltas(daily.days.find((row) => row.date === day.date), daily.baseline_names) : {}
      const dayLabel = `${day.demo ? 'Demo day' : 'Planning day'}, ${dateLabel.format(new Date(day.date))}`
      setState({ loaded: { plan: planResult.data, dayLabel, backtest: backtestResult.ok ? backtestResult.data : null, dayDeltas }, error: null })
    })()
    return () => { active = false; controller.abort() }
  }, [backtestData])

  const { loaded, error } = state
  const facts = useMemo(() => (loaded ? homeFacts(loaded.plan, loaded.backtest, loaded.dayLabel, loaded.dayDeltas) : null), [loaded])
  return { status: error ? 'error' : loaded ? 'ready' : 'loading', plan: loaded?.plan ?? null, facts, error }
}
