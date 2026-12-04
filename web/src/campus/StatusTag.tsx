import { STATUS_ICON, STATUS_LABEL, type CampusStatus } from './status'

/** Colour swatch + icon + text for one power status (never colour alone). */
export default function StatusTag({ status, swatch = false }: { status: CampusStatus; swatch?: boolean }) {
  const Icon = STATUS_ICON[status]
  return <span className={`campus-status campus-status--${status}`}>
    {swatch && <span className="campus-swatch" aria-hidden="true" />}
    <Icon className="campus-status-icon" size={16} strokeWidth={2.2} aria-hidden="true" />
    <span className="campus-status-text">{STATUS_LABEL[status]}</span>
  </span>
}
