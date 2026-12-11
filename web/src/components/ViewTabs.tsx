import { useRef } from 'react'
import { Building2, History, LayoutDashboard, Scale, type LucideIcon } from 'lucide-react'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import { tabOrder, type Tab } from './views'

const LABELS: Record<Tab, { label: string; icon: LucideIcon }> = {
  plan: { label: "Today's plan", icon: LayoutDashboard },
  campus: { label: 'Campus 3D', icon: Building2 },
  tradeoff: { label: 'Trade-off', icon: Scale },
  backtest: { label: 'Backtest results', icon: History },
}

/**
 * The four views as one tab list: a column in the sidebar on wide screens, a row of pills on narrow ones (CSS
 * decides). Arrow keys work both ways: left/up goes back, right/down goes on, Home and End jump to the ends.
 */
export default function ViewTabs({ active, onSelect }: { active: Tab; onSelect: (tab: Tab) => void }) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const indicator = useSlidingIndicator()
  return <div ref={indicator} className="page-tabs" role="tablist" aria-label="Gridpilot AI views">
    {tabOrder.map((tab, index) => {
      const { label, icon: Icon } = LABELS[tab]
      return <button key={tab} type="button" role="tab" id={`${tab}-tab`} aria-controls={`${tab}-panel`}
        aria-selected={active === tab} tabIndex={active === tab ? 0 : -1}
        ref={(element) => { buttons.current[index] = element }}
        onClick={() => onSelect(tab)}
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabOrder.length - 1
            : (index + (forward ? 1 : tabOrder.length - 1)) % tabOrder.length
          onSelect(tabOrder[next])
          buttons.current[next]?.focus()
        }}>
        <Icon aria-hidden="true" size={18} />
        <span>{label}</span>
      </button>
    })}
  </div>
}
