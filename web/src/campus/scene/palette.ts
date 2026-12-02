import type { PowerSource } from '../campusState'

// Explicit scene colours for the 3D campus. The power-source colours and backgrounds match the app tokens in
// App.css verbatim, so the scene, legend and charts agree. Everything else is a calm "architect's model"
// palette: cream towers, soft greens, pale paving (light) or a muted night-blue model (dark).

export type SceneTheme = 'light' | 'dark'

export interface ScenePalette {
  background: string
  navy: string
  /** Model base (plinth) side and the lawn on top of it. */
  plinthSide: string
  grass: string
  field: string
  fieldStripe: string
  fieldLine: string
  court: string
  courtAlt: string
  courtLine: string
  road: string
  path: string
  plaza: string
  parking: string
  water: string
  /** Building walls, roofs and window glass. */
  wall: string
  wallHover: string
  wallSelected: string
  /** Walls of a building with no power, and the hover/selection outline colour. */
  wallOff: string
  highlight: string
  roof: string
  roofDetail: string
  glass: string
  mosqueWall: string
  dome: string
  accent: string
  solarPanel: string
  trees: string[]
  trunk: string
  /** Lights. */
  hemiSky: string
  hemiGround: string
  sun: string
  hemiIntensity: number
  sunIntensity: number
  /** Power-source colours (app tokens). */
  source: Record<PowerSource, string>
}

const light: ScenePalette = {
  background: '#F4F7FB',
  navy: '#0B2545',
  plinthSide: '#DCE3EC',
  grass: '#A7CB94',
  field: '#7EBB68',
  fieldStripe: '#8BC575',
  fieldLine: '#FFFFFF',
  court: '#C98E70',
  courtAlt: '#8E8FC4',
  courtLine: '#FBF7EF',
  road: '#D9DDE2',
  path: '#E8E2D5',
  plaza: '#ECE6DA',
  parking: '#CFD4DA',
  water: '#8EC3E6',
  wall: '#F8F4EA',
  wallHover: '#FFFFFF',
  wallSelected: '#E3ECFB',
  wallOff: '#8E97A3',
  highlight: '#0B2545',
  roof: '#E6E1D6',
  roofDetail: '#D3CDC0',
  glass: '#7D93AE',
  mosqueWall: '#FCFAF4',
  dome: '#8FB5A1',
  accent: '#C9D6E6',
  solarPanel: '#2B3F5E',
  trees: ['#5C9C4C', '#4E8D44', '#6FAA56', '#428040'],
  trunk: '#8A6B50',
  hemiSky: '#FFFFFF',
  hemiGround: '#B9C7B0',
  sun: '#FFF6E6',
  hemiIntensity: 1.55,
  sunIntensity: 1.9,
  source: { grid: '#2F6FDB', solar: '#F5A623', battery: '#14A38B', generator: '#C2410C' },
}

const dark: ScenePalette = {
  background: '#07111F',
  navy: '#0B2545',
  plinthSide: '#16283F',
  grass: '#1E3A33',
  field: '#25523F',
  fieldStripe: '#2B5B47',
  fieldLine: '#CFE2D8',
  court: '#5C3D36',
  courtAlt: '#3E3F66',
  courtLine: '#C9D3DE',
  road: '#2C3B50',
  path: '#33435A',
  plaza: '#354459',
  parking: '#2A374A',
  water: '#1D4466',
  wall: '#BAC5D4',
  wallHover: '#D6DFEB',
  wallSelected: '#C7D8F5',
  wallOff: '#2A3340',
  highlight: '#FFFFFF',
  roof: '#8D9AAD',
  roofDetail: '#7A879A',
  glass: '#22324A',
  mosqueWall: '#CBD4E0',
  dome: '#5E8C78',
  accent: '#5B6E89',
  solarPanel: '#16243A',
  trees: ['#2F604A', '#285442', '#376D52', '#224A3B'],
  trunk: '#4B3C31',
  hemiSky: '#9DB4D6',
  hemiGround: '#1A2636',
  sun: '#C8D8F0',
  hemiIntensity: 1.25,
  sunIntensity: 1.15,
  source: { grid: '#5B8DEF', solar: '#F5A623', battery: '#2DBFA5', generator: '#E2622B' },
}

/** Scene colours for a theme; a fresh copy each call so callers may not mutate the shared palette. */
export function scenePalette(theme: SceneTheme): ScenePalette {
  const p = theme === 'dark' ? dark : light
  return { ...p, trees: [...p.trees], source: { ...p.source } }
}
