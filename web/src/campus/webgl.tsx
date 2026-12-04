import { Component, type ReactNode } from 'react'

/** Alt text for the static picture of the campus, shared by the view fallback and the hero. */
export const FALLBACK_ALT = 'Illustrative 3D model of the DIU campus seen from the south-east: main building, mosque, football field and round halls'

export function webglAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.WebGL2RenderingContext !== 'undefined'
}

/** Falls back to the static picture if the WebGL scene fails to start (driver blocklist, render error). */
export class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}
