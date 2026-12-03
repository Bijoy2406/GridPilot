import { X } from 'lucide-react'
import type { Building } from './campusData'
import type { BuildingState, CampusSlotState } from './campusState'
import StatusTag from './StatusTag'
import { KIND_LABEL, SOURCE_ORDER, STATUS_LABEL, buildingStatus, formatKw } from './status'

export interface BuildingPanelProps {
  building: Building
  state: BuildingState
  site: CampusSlotState
  onClose: () => void
}

/** Details for the selected building at the current slot. */
export default function BuildingPanel({ building, state, site, onClose }: BuildingPanelProps) {
  const status = buildingStatus(state, site)
  const titleId = `campus-panel-${building.id}`
  return <section className="campus-panel" role="region" aria-labelledby={titleId}>
    <header className="campus-panel-head">
      <div>
        <h3 id={titleId}>{building.name}</h3>
        <p className="campus-panel-meta">
          {KIND_LABEL[building.kind]} · {building.floors} {building.floors === 1 ? 'floor' : 'floors'}
        </p>
      </div>
      <button type="button" className="campus-icon-button" onClick={onClose} aria-label="Close building details">
        <X size={18} aria-hidden="true" />
      </button>
    </header>
    <dl className="campus-facts">
      <div><dt>Status</dt><dd><StatusTag status={status} /></dd></div>
      <div><dt>Load</dt><dd>{formatKw(state.loadKw)}</dd></div>
      <div><dt>Critical load</dt><dd>{state.critical ? 'Yes' : 'No'}</dd></div>
      <div><dt>Time</dt><dd>{site.time}</dd></div>
    </dl>
    <h4 className="campus-heading" id={`${titleId}-split`}>Where the power comes from</h4>
    <ul className="campus-split" aria-label="Source split">
      {SOURCE_ORDER.map((source) => <li key={source} className={`campus-status--${source}`}>
        <span className="campus-split-name"><span className="campus-swatch" aria-hidden="true" />
          {STATUS_LABEL[source]}</span>
        <span className="campus-split-kw">{formatKw(state.mix[source])}</span>
      </li>)}
    </ul>
    {!state.powered && site.mode === 'grid-only' && <p className="campus-note campus-note--warn">
      Grid outage: a grid-only site has no backup, so this building is dark.
    </p>}
    {state.powered && site.outage && site.mode === 'plan' && <p className="campus-note">
      Grid outage: Gridpilot AI's plan keeps the lights on from the battery, generator and solar.
    </p>}
  </section>
}
