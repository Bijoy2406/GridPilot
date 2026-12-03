import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanResponse } from '../api/client'
import { planFixture } from '../test/fixtures'
import type { CampusCanvasProps } from './scene/CampusCanvas'
import CampusHero from './CampusHero'

const sceneBroken = { value: false }
vi.mock('./scene/CampusCanvas', () => ({
  default: (props: CampusCanvasProps) => sceneBroken.value ? (() => { throw new Error('webgl context failed') })() : <div data-testid="campus-canvas" data-slot={props.state?.slot ?? ''}
    data-mode={props.state?.mode ?? ''} data-auto-rotate={String(Boolean(props.autoRotate))}
    data-has-select={String(Boolean(props.onSelect))} />,
}))

function outagePlan(): PlanResponse {
  const base = planFixture()
  const fill = (v: number) => Array<number>(96).fill(v)
  const schedule = {
    ...base.plan.schedule,
    base_load_kw: fill(100), hvac_kw: fill(20), ev_charge_kw: fill(0), grid_import_kw: fill(120),
    solar_used_kw: fill(0), battery_discharge_kw: fill(0), generator_kw: fill(0),
  }
  const outage = Array<boolean>(96).fill(false)
  for (const i of [72, 73]) {
    outage[i] = true; schedule.grid_import_kw[i] = 0; schedule.battery_discharge_kw[i] = 90; schedule.generator_kw[i] = 30
  }
  return { ...base, plan: { ...base.plan, schedule }, signals: { ...base.signals, outage } }
}

const HONESTY = 'Illustrative model of the DIU campus · simulated energy data'
const DARK = 'Grid outage — without Gridpilot AI'
const LIT = 'With Gridpilot AI: battery and generator keep 16 of 16 buildings powered'
const live = () => document.querySelector('[aria-live="polite"]') as HTMLElement

function media(reduced: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: reduced && query.includes('reduce'), media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList)
}

beforeEach(() => {
  Object.defineProperty(window, 'WebGL2RenderingContext', { value: class {}, configurable: true })
})
afterEach(() => {
  sceneBroken.value = false
  vi.useRealTimers(); vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'WebGL2RenderingContext')
})

describe('CampusHero', () => {
  // Must stay first: React.lazy only suspends until the (mocked) chunk has resolved once in this file.
  it('shows the static picture while the 3D chunk loads', async () => {
    media(false)
    render(<CampusHero plan={outagePlan()} theme="light" />)
    expect(screen.getByRole('img')).toHaveAttribute('src', '/campus-fallback.webp')
    expect(await screen.findByTestId('campus-canvas')).toBeInTheDocument()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('loops daytime, grid-only outage, plan outage and back, on timers', async () => {
    media(false)
    vi.useFakeTimers()
    render(<CampusHero plan={outagePlan()} theme="light" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    const canvas = () => screen.getByTestId('campus-canvas')
    expect([canvas().dataset.slot, canvas().dataset.mode]).toEqual(['48', 'plan'])
    expect(live().textContent).not.toContain('Grid outage')

    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect([canvas().dataset.slot, canvas().dataset.mode]).toEqual(['72', 'grid-only'])
    expect(live().textContent).toBe(DARK)

    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect([canvas().dataset.slot, canvas().dataset.mode]).toEqual(['72', 'plan'])
    expect(live().textContent).toBe(LIT)

    await act(async () => { await vi.advanceTimersByTimeAsync(4000) })
    expect([canvas().dataset.slot, canvas().dataset.mode]).toEqual(['48', 'plan'])
    expect(screen.getByText(HONESTY)).toBeInTheDocument()
  })

  it('rotates, but offers no selection', async () => {
    media(false)
    render(<CampusHero plan={outagePlan()} theme="dark" />)
    const canvas = await screen.findByTestId('campus-canvas')
    expect(canvas.dataset.autoRotate).toBe('true')
    expect(canvas.dataset.hasSelect).toBe('false')
    expect(screen.queryByRole('slider')).toBeNull()
  })

  it('shows the static lit step with manual buttons under reduced motion', async () => {
    media(true)
    vi.useFakeTimers()
    render(<CampusHero plan={outagePlan()} theme="light" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    const canvas = screen.getByTestId('campus-canvas')
    expect([canvas.dataset.slot, canvas.dataset.mode, canvas.dataset.autoRotate]).toEqual(['72', 'plan', 'false'])
    expect(screen.getAllByText(LIT).length).toBeGreaterThan(0)

    await act(async () => { await vi.advanceTimersByTimeAsync(30000) })
    expect(canvas.dataset.mode).toBe('plan') // no loop

    fireEvent.click(screen.getByRole('button', { name: 'Show the outage story' }))
    expect(canvas.dataset.slot).toBe('48')
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    expect([canvas.dataset.slot, canvas.dataset.mode]).toEqual(['72', 'grid-only'])
    expect(live().textContent).toBe(DARK)
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    expect(canvas.dataset.mode).toBe('plan')
    fireEvent.click(screen.getByRole('button', { name: 'Previous step' }))
    expect(canvas.dataset.mode).toBe('grid-only')
  })

  it('shows the fallback image with alt text and captions when WebGL is missing', () => {
    media(false)
    Reflect.deleteProperty(window, 'WebGL2RenderingContext')
    render(<CampusHero plan={outagePlan()} theme="light" />)
    const img = screen.getByRole('img')
    expect(img).toHaveAttribute('src', '/campus-fallback.webp')
    expect(img.getAttribute('alt')).toMatch(/DIU campus/)
    expect(screen.queryByTestId('campus-canvas')).toBeNull()
    expect(screen.getByText(HONESTY)).toBeInTheDocument()
    expect(live().textContent).toBe(LIT)
  })

  it('shows a neutral static scene for a null plan', async () => {
    media(false)
    vi.useFakeTimers()
    render(<CampusHero plan={null} theme="light" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(20000) })
    const canvas = screen.getByTestId('campus-canvas')
    expect(canvas.dataset.slot).toBe('')
    expect(screen.getAllByText(/Gridpilot AI/).length).toBeGreaterThan(0)
    expect(screen.getByText(HONESTY)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('falls back to the static picture when the 3D scene throws', async () => {
    media(false)
    sceneBroken.value = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<CampusHero plan={outagePlan()} theme="light" />)
    await screen.findByRole('img')
    await act(async () => { await Promise.resolve() })
    expect(screen.getByRole('img')).toHaveAttribute('src', '/campus-fallback.webp')
    expect(screen.queryByTestId('campus-canvas')).toBeNull()
    expect(screen.getByText(HONESTY)).toBeInTheDocument()
  })
})
