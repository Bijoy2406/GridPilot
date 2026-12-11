import { useId } from 'react'

export default function WeightSlider({ value = 0.5, onChange }: {
  value?: number
  onChange: (value: number) => void
}) {
  const id = useId()
  const costShare = Math.round(value * 100)
  const meaning = value === 0 ? 'Cleanest' : value === 1 ? 'Cheapest'
    : value >= 0.4 && value <= 0.6 ? 'Balanced'
      : value < 0.4 ? 'weighted toward lower CO₂' : 'weighted toward lower cost'
  const valueText = `Balance: ${costShare}% cost · ${100 - costShare}% CO₂ (${meaning})`

  return <div className="weight-control">
    <label htmlFor={id}>Cost vs carbon</label>
    <input id={id} type="range" min={0} max={1} step={0.05} value={value}
      aria-valuetext={valueText} aria-describedby={`${id}-note`}
      onChange={(event) => onChange(event.target.valueAsNumber)} />
    <div className="weight-endpoints"><span>Cleanest</span><span>Cheapest</span></div>
    <p className="weight-value">{valueText}</p>
    <p id={`${id}-note`} className="muted weight-note">Cost and CO₂ trade off only a little on this site because grid emissions per kWh stay constant. The plan changes mostly between Cleanest and about 26% cost weight. Beyond that, it stays the cheapest plan.</p>
  </div>
}
