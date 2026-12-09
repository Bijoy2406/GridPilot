import { useMemo } from 'react'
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

export default function PlanSummary({ plan, source, selectedDate, onSeeLimits, comparison = true }: { plan: PlanResponse; source: BacktestData; selectedDate: string; onSeeLimits: () => void; comparison?: boolean }) {
  const safe = plan.safe && plan.risk_ok && plan.plan.risk?.ok !== false && plan.override?.feasible !== false
  const rows = useMemo(() => buildScheduleRows(plan), [plan])
  const sameDay = useSameDay(plan, source, selectedDate)
  const deltas = kpiDeltas(sameDay.day, sameDay.result?.ok ? sameDay.result.data.baseline_names : {})
  const outage = outageSummary(rows)
  const generatorKw = plan.plan.schedule.generator_kw
  const generatorUsed = plan.plan.totals.generator_hours > 0
  return <>
    <PlanWarnings plan={plan} />
    <div className="plan-status">
      <span className="status-badge">{plan.plan.status}</span>
      <span className={`status-badge ${safe ? 'safe-badge' : 'unsafe-badge'}`}>{safe ? 'Safe' : 'NOT safe'}</span>
      {plan.cached && <span className="status-badge">cached</span>}
      {plan.weight !== plan.weight_requested && <span className="status-badge">Solved at w = {plan.weight.toFixed(2)}</span>}
    </div>
    <dl className="summary-cards">
      <KpiTile featured label="Cost · BDT" value={<AnimatedValue value={plan.plan.totals.cost_bdt} format={formatBdt} />} delta={deltas.cost} />
      <KpiTile label="CO2 · kg" value={<AnimatedValue value={plan.plan.totals.co2_kg} format={formatKg} />} delta={deltas.co2} />
      <KpiTile label="Generator hours · h" value={<AnimatedValue value={plan.plan.totals.generator_hours} format={formatHours} />}
        note={generatorUsed ? 'Generator output over the day' : 'Not needed on this plan'} trend={generatorUsed ? generatorKw : undefined} />
      <KpiTile label="Outage window" value={outage.window ?? 'None'}
        note={outage.window ? `Carried by ${list(outage.sources)}` : 'The grid stays up all day'} />
    </dl>
    <p className="muted kpi-footnote">Totals are reported directly by the planner.{(deltas.cost || deltas.co2) && ' Changes compare the backtest\'s settled numbers for this day.'}</p>
    {comparison && <SameDayComparison plan={plan} source={source} selectedDate={selectedDate} onSeeLimits={onSeeLimits} />}
    <OutageTimeline rows={rows} />
    <ScheduleCharts response={safe ? plan : { ...plan, safe: false }} />
  </>
}
