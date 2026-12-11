import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { KpiDelta } from './kpiDeltas'
import Sparkline from './Sparkline'

export interface KpiTileProps {
  /** The name with its unit, e.g. "Planned cost · BDT". */
  label: string
  value: ReactNode
  delta?: KpiDelta
  note?: string
  /** A real per-slot series; omitted when the planner reports no such series. */
  trend?: readonly number[]
  featured?: boolean
}

const WORDS = { good: 'Improvement: ', bad: 'Worse: ', neutral: '' } as const
const ARROW = { down: ArrowDownRight, up: ArrowUpRight, flat: Minus } as const

/**
 * One headline number, as a group inside a <dl> (so it stays a focusable label and value). The change badge and
 * trend line follow the KPI cards of Dashboard Shell (isaiahbjork, MIT) and Layro's Charts & KPI Cards (MIT): a
 * change says in words whether it is an improvement, so colour is never the only cue.
 */
export default function KpiTile({ label, value, delta, note, trend, featured = false }: KpiTileProps) {
  const Arrow = delta ? ARROW[delta.direction] : null
  return <div tabIndex={0} className={`kpi-tile${featured ? ' kpi-tile--featured' : ''}`}>
    <dt>{label}</dt>
    <dd className="kpi-value">{value}</dd>
    {delta && Arrow && <dd className={`kpi-delta kpi-delta--${delta.tone}`}>
      <span className="kpi-badge">
        <Arrow aria-hidden="true" size={14} strokeWidth={2.25} />
        <span className="sr-only">{WORDS[delta.tone]}</span>
        {delta.text}
      </span>
      <span className="kpi-versus">{delta.versus}</span>
    </dd>}
    {note && <dd className="kpi-note">{note}</dd>}
    {trend && <dd className="kpi-trend" aria-hidden="true"><Sparkline values={trend} /></dd>}
  </div>
}
