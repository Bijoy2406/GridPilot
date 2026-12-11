const W = 100
const H = 32

/**
 * A small step chart of one real series (as the plan has it: power holds for a whole slot), drawn in SVG with
 * no chart library. Decorative: the numbers it shows are stated in text next to it.
 */
export default function Sparkline({ values }: { values: readonly number[] }) {
  if (values.length < 2) return null
  const low = Math.min(...values)
  const span = Math.max(...values) - low
  const x = (i: number) => (i / (values.length - 1)) * W
  const y = (v: number) => (span === 0 ? H / 2 : H - 2 - ((v - low) / span) * (H - 4))
  const line = values.map((v, i) => (i === 0 ? `M ${x(0)} ${y(v)}` : `H ${x(i)} V ${y(v)}`)).join(' ')
  return <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path className="sparkline-area" d={`${line} V ${H} H 0 Z`} />
    <path className="sparkline-line" d={line} vectorEffect="non-scaling-stroke" />
  </svg>
}
