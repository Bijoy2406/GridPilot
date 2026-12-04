import StatusTag from './StatusTag'
import { STATUS_ORDER } from './status'

/** What each building colour means; every entry pairs a swatch with an icon and a word. */
export default function CampusLegend() {
  return <div className="campus-legend">
    <h3 className="campus-heading" id="campus-legend-title">Power status</h3>
    <ul aria-label="Power status legend">
      {STATUS_ORDER.map((status) => <li key={status}><StatusTag status={status} swatch /></li>)}
    </ul>
    <p className="campus-note">Moving lights show where each building's power comes from.</p>
  </div>
}
