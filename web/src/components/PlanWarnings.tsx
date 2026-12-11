import { ShieldAlert } from 'lucide-react'
import type { PlanResponse } from '../api/client'
import { planSlotMinutes, safetyText } from './safetyText'

function failedCheckLead(plan: PlanResponse, reasonCount: number) {
  if (reasonCount) return reasonCount === 1 ? 'Failed safety check:' : 'Failed safety checks:'
  if (plan.override?.feasible === false) return "Failed check: the operator overrides cannot all be met together with the plan's hard constraints."
  if (plan.plan.status !== 'optimal') return `Failed check: the planner returned status '${plan.plan.status}'.`
  return 'The planner did not confirm every hard constraint for this plan.'
}

export default function PlanWarnings({ plan, unsafe = false, banners = [], onAskWhy }: { plan: PlanResponse; unsafe?: boolean; banners?: string[]; onAskWhy?: () => void }) {
  const notSafe = unsafe || !plan.safe || !plan.risk_ok || plan.plan.risk?.ok === false || plan.override?.feasible === false
  const { reasonCount, visible, folded } = safetyText(notSafe ? plan.plan.risk?.reasons ?? [] : [], [
    ...banners, ...plan.banners,
    ...(plan.forecast_fallback.used ? [plan.forecast_fallback.note ?? 'Forecast fallback used.'] : []),
    ...(plan.signal_fallback.used ? [plan.signal_fallback.note ?? 'Signal fallback used.'] : []),
  ], planSlotMinutes(plan), notSafe)
  const lead = notSafe ? failedCheckLead(plan, reasonCount) : null
  if (!notSafe && visible.length === 0) return null
  return <section className={`warning ${notSafe ? 'unsafe' : ''}`}>
    <div role="alert" aria-label="Plan warnings">
      <h3>{notSafe ? <><ShieldAlert size={20} aria-hidden="true" />NOT SAFE TO EXECUTE</> : 'Plan warnings'}</h3>
      {lead && <p>{lead}</p>}
      {visible.length > 0 && <ul>{visible.map(line => <li key={line}>{line}</li>)}</ul>}
      {notSafe && <p className="unsafe-reminder">Diagnostic only. This plan does not meet every hard constraint and must not be executed.</p>}
      {folded.length > 0 && <details className="planner-notes">
        <summary>All planner notes ({folded.length})</summary>
        <ul>{folded.map(line => <li key={line}>{line}</li>)}</ul>
      </details>}
    </div>
    {notSafe && onAskWhy && <button type="button" className="ask-why" onClick={onAskWhy}>Ask why</button>}
  </section>
}
