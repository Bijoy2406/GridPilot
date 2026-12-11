import type { SupplyMix } from './campusState'
import { SOURCE_ORDER, STATUS_ICON, STATUS_LABEL, formatKw } from './status'

/**
 * What each source is supplying at the shown time (the plan's own figures, or grid only in the comparison
 * mode). Plain numbers on purpose: during playback they change several times a second. Not a live region;
 * the view announces the slot itself.
 */
export default function CampusSupply({ supply }: { supply: SupplyMix }) {
  return <ul className="campus-supply" aria-label="Power from each source">
    {SOURCE_ORDER.map((source) => {
      const Icon = STATUS_ICON[source]
      return <li key={source} className={`campus-status--${source}${supply[source] > 0 ? '' : ' is-idle'}`}>
        <Icon aria-hidden="true" size={16} />
        <span className="campus-supply-name">{STATUS_LABEL[source]}</span>
        <strong>{formatKw(supply[source])}</strong>
      </li>
    })}
  </ul>
}
