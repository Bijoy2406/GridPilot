import type { CSSProperties } from 'react'
import { Pause, Play } from 'lucide-react'

export interface TimelineBlock { start: number; end: number; label: string }

export interface CampusTimelineProps {
  count: number
  slot: number
  time: string
  outage: boolean
  outages: TimelineBlock[]
  playing: boolean
  playDisabled: boolean
  onChange: (slot: number) => void
  onTogglePlay: () => void
}

/** 24-hour slider over the plan's 15-minute slots, with outage marks and "Play the day". */
export default function CampusTimeline({
  count, slot, time, outage, outages, playing, playDisabled, onChange, onTogglePlay,
}: CampusTimelineProps) {
  const pct = (i: number) => `${(i / Math.max(1, count - 1)) * 100}%`
  return <div className="campus-timeline">
    <button type="button" className="campus-play" onClick={onTogglePlay} disabled={playDisabled}
      aria-label={playing ? 'Pause' : 'Play the day'}>
      {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      <span aria-hidden="true">{playing ? 'Pause' : 'Play'}</span>
    </button>
    <div className="campus-clock" aria-hidden="true">
      <span className="campus-time">{time}</span>
      {outage && <span className="campus-outage-badge">Grid outage</span>}
    </div>
    <div className="campus-track"
      style={{ '--progress': `${(slot / Math.max(1, count - 1)) * 100}%` } as CSSProperties}>
      <div className="campus-track-marks" aria-hidden="true">
        {outages.map((b) => <span key={b.start} className="campus-track-outage"
          style={{ left: pct(b.start), width: pct(b.end - b.start) }} />)}
      </div>
      <input type="range" min={0} max={Math.max(0, count - 1)} step={1} value={slot}
        aria-label="Time of day" aria-valuetext={`${time}${outage ? ', grid outage' : ''}`}
        onChange={(e) => onChange(Number(e.target.value))} />
      <div className="campus-track-scale" aria-hidden="true">
        <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span>
      </div>
    </div>
    {(outages.length > 0 || playDisabled) && <div className="campus-timeline-notes">
      {outages.map((b) => <span key={b.start} className="campus-outage-key">
        <span className="campus-outage-key-mark" aria-hidden="true" />Outage {b.label}</span>)}
      {playDisabled && <span className="campus-note">Play is off because your device asks for reduced motion.</span>}
    </div>}
  </div>
}
