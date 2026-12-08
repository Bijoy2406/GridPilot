/**
 * SVG paths that join `count` evenly spaced points on one edge of a width x height box to the middle of the
 * opposite edge: left to right, or top to bottom when `vertical`.
 */
export function beamPaths(count: number, width: number, height: number, vertical: boolean): string[] {
  return Array.from({ length: count }, (_, i) => {
    const at = (i + 0.5) / count
    if (vertical) {
      const x = at * width
      return `M ${x} 0 C ${x} ${height / 2} ${width / 2} ${height / 2} ${width / 2} ${height}`
    }
    const y = at * height
    return `M 0 ${y} C ${width / 2} ${y} ${width / 2} ${height / 2} ${width} ${height / 2}`
  })
}
