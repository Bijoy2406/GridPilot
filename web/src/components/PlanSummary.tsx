import { useMemo, type ReactNode } from 'react'
import { CircleAlert, LoaderCircle, ShieldAlert, ShieldCheck } from 'lucide-react'
import type { PlanResponse } from '../api/client'
import type { BacktestData } from '../backtest/data'
import ScheduleCharts from '../chart/ScheduleCharts'
import { outageSummary } from '../chart/outageStory'
import { buildScheduleRows } from '../chart/scheduleData'
import { formatBdt, formatKg, formatHours } from '../formatting'
import AnimatedValue from './AnimatedValue'
import KpiTile from './KpiTile'
import { kpiDeltas } from './kpiDeltas'
import OutageTimeline from './OutageTimeline'
import SameDayComparison from './SameDayComparison'
import PlanWarnings from './PlanWarnings'
import { useSameDay } from './useSameDay'

const list = (words: string[]) => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
const notCompared = 'Not compared: this plan is not safe to execute'
const uncheckedVerdict = 'New setting not checked · the plan below is the previous one'

export default function PlanSummary({ plan, source, selectedDate, onSeeLimits, onAskWhy, comparison = true, tuning, checking = false, stale }: { plan: PlanResponse; source: BacktestData; selectedDate: string; onSeeLimits: () => void; onAskWhy?: () => void; comparison?: boolean; tuning?: ReactNode; checking?: boolean; stale?: boolean }) {
  const safe = plan.safe && plan.risk_ok && plan.plan.risk?.ok !== false && plan.override?.feasible !== false
  const rows = useMemo(() => buildScheduleRows(plan), [plan])
  const sameDay = useSameDay(plan, source, selectedDate)
  const deltas = safe ? kpiDeltas(sameDay.day, sameDay.result?.ok ? sameDay.result.data.baseline_names : {}) : {}
  const outage = outageSummary(rows)
  const sources = list(outage.sources)
  const outageNote = !outage.window ? 'The grid stays up all day'
    : safe ? `Carried by ${sources}` : `Planned supply, not verified safe: ${sources || 'none shown'}`
  const settledVerdict = !safe ? 'NOT SAFE TO EXECUTE · see the failed check above'
    : outage.window ? `Safe to execute · covers the ${outage.window} grid outage${sources ? ` with ${sources}` : ''}`
      : 'Safe to execute · no grid outage on this day'
  const VerdictIcon = stale ? CircleAlert : checking ? LoaderCircle : safe ? ShieldCheck : ShieldAlert
  const verdictTone = stale ? 'stale' : checking ? 'checking' : safe ? 'safe' : 'unsafe'
  const verdict = stale ? uncheckedVerdict : checking ? 'Checking the new plan…' : settledVerdict
  const solvedAtDifferentWeight = plan.weight !== plan.weight_requested
  const generatorKw = plan.plan.schedule.generator_kw
  const generatorUsed = plan.plan.totals.generator_hours > 0
  return <>
    <PlanWarnings plan={plan} onAskWhy={onAskWhy} />
    <div className="plan-status">
      <p className={`plan-verdict plan-verdict--${verdictTone}`}>
        <VerdictIcon size={20} aria-hidden="true" />
        <span className="plan-verdict-copy" data-settled-verdict={checking || stale ? settledVerdict : undefined}
          data-unchecked-verdict={stale === undefined ? undefined : uncheckedVerdict}>
          <span>{verdict}</span>
        </span>
      </p>
      {(safe || plan.cached || solvedAtDifferentWeight) && <p className="plan-meta">
        {safe && <span>{plan.plan.status === 'optimal' ? 'Optimal plan' : plan.plan.status}</span>}
        {plan.cached && <span>Saved plan</span>}
        {solvedAtDifferentWeight && <span>Solved at {Math.round(plan.weight * 100)}% cost weight</span>}
      </p>}
    </div>
    <dl className="summary-cards">
      <KpiTile featured={safe} label="Planned cost · BDT" value={<AnimatedValue value={plan.plan.totals.cost_bdt} format={formatBdt} />}
        {...(safe ? { delta: deltas.cost } : { note: notCompared })} />
      <KpiTile label="Planned CO₂ · kg" value={<AnimatedValue value={plan.plan.totals.co2_kg} format={formatKg} />}
        {...(safe ? { delta: deltas.co2 } : { note: notCompared })} />
      <KpiTile label="Generator hours · h" value={<AnimatedValue value={plan.plan.totals.generator_hours} format={formatHours} />}
        note={generatorUsed ? 'Generator output over the day' : 'Not needed on this plan'} trend={generatorUsed ? generatorKw : undefined} />
      <KpiTile label="Outage window" value={outage.window ?? 'None'} note={outageNote} />
    </dl>
    <p className="kpi-footnote">Tiles show the planner's totals for this plan.{(deltas.cost || deltas.co2) && ' Changes compare settled backtest results for this day.'}</p>
    <OutageTimeline rows={rows} />
    {tuning}
    <ScheduleCharts response={plan} diagnostic={!safe} />
    {comparison && <SameDayComparison plan={plan} source={source} selectedDate={selectedDate} onSeeLimits={onSeeLimits} diagnostic={!safe} />}
  </>
}
