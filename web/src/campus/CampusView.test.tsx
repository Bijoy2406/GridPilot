import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanResponse } from '../api/client'
import { fakeLayout } from '../test/layout'
import { planFixture } from '../test/fixtures'
import type { CampusCanvasProps } from './scene/CampusCanvas'
import CampusView from './CampusView'
import { KEY_SLOT_MS, QUIET_SLOT_MS } from './timeline'

// Observed weather is fetched by the view; tests set it here instead of reaching the network.
const weatherMock = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('./weather', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./weather')>()),
  useWeather: () => weatherMock.value,
}))

// The WebGL scene cannot run in jsdom. The stub keeps the props observable and lets a test "click" a building
// or empty ground the way the real canvas does.
vi.mock('./scene/CampusCanvas', () => ({
  default: (props: CampusCanvasProps) => <div data-testid="campus-canvas" data-selected={props.selectedId ?? ''}
    data-auto-rotate={String(Boolean(props.autoRotate))} data-quality={props.quality ?? ''}>
    <button type="button" onClick={() => props.onSelect?.('mosque')}>scene: click mosque</button>
    <button type="button" onClick={() => props.onSelect?.(null)}>scene: click ground</button>
  </div>,
}))

const BUILDINGS = 16
const OUTAGE = [72, 73, 74, 75, 76, 77, 78, 79] // 18:00-20:00

/** A day with grid all day, solar 10:00-16:00 and an evening outage served by battery and generator. */
function campusPlan(): PlanResponse {
  const base = planFixture()
  const fill = (v: number) => Array<number>(96).fill(v)
  const schedule = {
    ...base.plan.schedule,
    base_load_kw: fill(100), hvac_kw: fill(20), ev_charge_kw: fill(0), grid_import_kw: fill(120),
    solar_used_kw: fill(0), battery_discharge_kw: fill(0), generator_kw: fill(0),
  }
  for (let i = 40; i < 64; i++) { schedule.solar_used_kw[i] = 40; schedule.grid_import_kw[i] = 80 }
  const outage = [...base.signals.outage]
  for (const i of OUTAGE) {
    outage[i] = true
    schedule.grid_import_kw[i] = 0
    schedule.battery_discharge_kw[i] = 90
    schedule.generator_kw[i] = 30
  }
  return { ...base, plan: { ...base.plan, schedule }, signals: { ...base.signals, outage } }
}

const list = () => screen.getByRole('list', { name: 'Campus buildings' })
const listButton = (name: RegExp) => within(list()).getByRole('button', { name })
const slider = () => screen.getByRole('slider', { name: 'Time of day' })
const live = () => document.querySelector('[aria-live="polite"]') as HTMLElement

function reducedMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: matches && query.includes('reduce'), media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList)
}

/** matchMedia where only the listed fragments match (e.g. '640px'); reduced motion via 'reduce'. */
function mediaMatching(...fragments: string[]) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: fragments.some((f) => query.includes(f)), media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList)
}

function hardware(cores: number) {
  Object.defineProperty(navigator, 'hardwareConcurrency', { value: cores, configurable: true })
}

async function renderView(plan: PlanResponse | null = campusPlan()) {
  const view = render(<CampusView plan={plan} theme="light" />)
  if (plan) await screen.findByTestId('campus-canvas')
  return view
}

describe('CampusView', () => {
  beforeEach(() => {
    vi.stubGlobal('WebGL2RenderingContext', class {})
  })
  afterEach(() => { vi.useRealTimers() })

  it('shows a loading state and an empty state without a plan, always with the honesty caption', () => {
    const { rerender } = render(<CampusView plan={null} theme="light" loading />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading the day plan')
    expect(screen.getByText(/Illustrative model of the DIU campus · Gridpilot AI's planner on a campus-scale demo site · simulated energy data/)).toBeVisible()
    rerender(<CampusView plan={null} theme="light" />)
    expect(screen.getByText('No planning days available.')).toBeInTheDocument()
    expect(screen.queryByTestId('campus-canvas')).toBeNull()
  })

  it('lists every building with a status and shows a legend with icon and text for each status', async () => {
    await renderView()
    const buttons = within(list()).getAllByRole('button')
    expect(buttons).toHaveLength(BUILDINGS)
    // Midday in plan mode: grid is the largest share for every building (80 kW grid, 40 kW solar).
    buttons.forEach((b) => expect(b).toHaveTextContent(/Grid$/))
    expect(listButton(/DIU Central Jame Mosque/)).toHaveAccessibleName('DIU Central Jame Mosque: Grid')
    const legend = screen.getByRole('list', { name: 'Power status legend' })
    const items = within(legend).getAllByRole('listitem')
    expect(items.map((i) => i.textContent)).toEqual(['Grid', 'Solar', 'Battery', 'Generator', 'No power'])
    items.forEach((i) => expect(i.querySelector('svg')).not.toBeNull())
    expect(screen.getByText(/Illustrative model of the DIU campus/)).toBeVisible()
  })

  it('opens the building panel from the keyboard with exact loads and closes it with Escape', async () => {
    const user = userEvent.setup()
    await renderView()
    const main = listButton(/Daffodil International University Main Building/)
    main.focus()
    await user.keyboard('{Enter}')
    const panel = screen.getByRole('region', { name: 'Daffodil International University Main Building' })
    expect(main).toHaveAttribute('aria-pressed', 'true')
    expect(panel).toHaveTextContent('Administration')
    expect(panel).toHaveTextContent('14 floors')
    expect(within(panel).getByText('Status').nextElementSibling).toHaveTextContent('Grid')
    // load = 0.1433 x 100 kW base + 0.1711 x 20 kW HVAC = 17.752 kW; split 80:40 grid:solar
    expect(within(panel).getByText('Load').nextElementSibling).toHaveTextContent('17.8 kW')
    const split = within(panel).getByRole('list', { name: 'Source split' })
    expect(within(split).getAllByRole('listitem').map((i) => i.textContent))
      .toEqual(['Grid11.8 kW', 'Solar5.9 kW', 'Battery0.0 kW', 'Generator0.0 kW'])
    expect(within(panel).getByText('Critical load').nextElementSibling).toHaveTextContent('Yes')
    expect(screen.getByTestId('campus-canvas')).toHaveAttribute('data-selected', 'main-curved')

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Daffodil International University Main Building' })).toBeNull()
    expect(main).toHaveAttribute('aria-pressed', 'false')
    expect(main).toHaveFocus()
  })

  it('ignores Escape typed in an input outside the campus view', async () => {
    const user = userEvent.setup()
    render(<><input aria-label="Outside box" /><CampusView plan={campusPlan()} theme="light" /></>)
    await screen.findByTestId('campus-canvas')
    await user.click(listButton(/Residential Hall East/))
    const outside = screen.getByRole('textbox', { name: 'Outside box' })
    outside.focus()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('region', { name: 'Residential Hall East' })).toBeInTheDocument()
    expect(outside).toHaveFocus()
    listButton(/Residential Hall East/).focus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Residential Hall East' })).toBeNull()
  })

  it('closes with Escape from inside the panel and returns focus to the list button, without side effects in a state updater', async () => {
    const user = userEvent.setup()
    render(<StrictMode><CampusView plan={campusPlan()} theme="light" /></StrictMode>)
    await screen.findByTestId('campus-canvas')
    const button = listButton(/Residential Hall East/)
    await user.click(button)
    const focusSpy = vi.spyOn(button, 'focus')
    await user.click(screen.getByRole('button', { name: 'Close building details' }))
    expect(screen.queryByRole('region', { name: 'Residential Hall East' })).toBeNull()
    expect(button).toHaveFocus()
    // A side effect inside a state updater runs twice under StrictMode.
    expect(focusSpy).toHaveBeenCalledTimes(1)
  })

  it('selects from the scene and closes on a click on empty ground or the close button', async () => {
    const user = userEvent.setup()
    await renderView()
    await user.click(screen.getByRole('button', { name: 'scene: click mosque' }))
    const panel = screen.getByRole('region', { name: 'DIU Central Jame Mosque' })
    expect(panel).toHaveTextContent('Mosque')
    expect(within(panel).getByText('Critical load').nextElementSibling).toHaveTextContent('Yes')
    await user.click(screen.getByRole('button', { name: 'scene: click ground' }))
    expect(screen.queryByRole('region', { name: 'DIU Central Jame Mosque' })).toBeNull()
    await user.click(listButton(/Residential Hall East/))
    expect(screen.getByRole('region', { name: 'Residential Hall East' })).toHaveTextContent('No')
    await user.click(screen.getByRole('button', { name: 'Close building details' }))
    expect(screen.queryByRole('region', { name: 'Residential Hall East' })).toBeNull()
  })

  it('moves through the day with the timeline and announces time and outage politely', async () => {
    await renderView()
    expect(screen.getByText('12:00', { selector: '.campus-time' })).toBeInTheDocument()
    expect(screen.getByText('Outage 18:00–20:00')).toBeInTheDocument()
    fireEvent.change(slider(), { target: { value: '72' } })
    expect(screen.getByText('18:00', { selector: '.campus-time' })).toBeInTheDocument()
    expect(slider()).toHaveAttribute('aria-valuetext', '18:00, grid outage')
    // Battery 90 kW + generator 30 kW: battery is the dominant source for every building.
    within(list()).getAllByRole('button').forEach((b) => expect(b).toHaveTextContent(/Battery$/))
    await waitFor(() => expect(live()).toHaveTextContent(
      '18:00, grid outage, with Gridpilot AI plan: 16 of 16 buildings powered.'))
  })

  it('compares without and with Gridpilot AI during the outage', async () => {
    const user = userEvent.setup()
    await renderView()
    const withPlan = screen.getByRole('button', { name: 'With Gridpilot AI plan' })
    const gridOnly = screen.getByRole('button', { name: 'Without Gridpilot AI (grid only)' })
    expect(withPlan).toHaveAttribute('aria-pressed', 'true')
    expect(gridOnly).toHaveAttribute('aria-pressed', 'false')
    fireEvent.change(slider(), { target: { value: '74' } })
    await user.click(listButton(/Department of Innovation/))
    await user.click(gridOnly)
    expect(gridOnly).toHaveAttribute('aria-pressed', 'true')
    within(list()).getAllByRole('button').forEach((b) => expect(b).toHaveTextContent(/No power$/))
    const panel = screen.getByRole('region', { name: 'Department of Innovation' })
    expect(within(panel).getByText('Status').nextElementSibling).toHaveTextContent('No power')
    await waitFor(() => expect(live()).toHaveTextContent('0 of 16 buildings powered'))
    await user.click(withPlan)
    expect(within(panel).getByText('Status').nextElementSibling).toHaveTextContent('Battery')
    // Outside the outage the grid-only site is simply on grid.
    await user.click(gridOnly)
    fireEvent.change(slider(), { target: { value: '48' } })
    within(list()).getAllByRole('button').forEach((b) => expect(b).toHaveTextContent(/Grid$/))
  })

  it('plays the day forward and pauses', async () => {
    reducedMotion(false)
    await renderView()
    fireEvent.change(slider(), { target: { value: '0' } })
    vi.useFakeTimers()
    act(() => { screen.getByRole('button', { name: 'Play the day' }).click() })
    expect(screen.getByTestId('campus-canvas')).toHaveAttribute('data-auto-rotate', 'true')
    // Night slots are quiet: one slot every QUIET_SLOT_MS.
    act(() => { vi.advanceTimersByTime(1700) })
    const played = Math.floor(1700 / QUIET_SLOT_MS)
    expect(Number((slider() as HTMLInputElement).value)).toBe(played)
    act(() => { screen.getByRole('button', { name: 'Pause' }).click() })
    act(() => { vi.advanceTimersByTime(2000) })
    expect(Number((slider() as HTMLInputElement).value)).toBe(played)
  })

  it('slows down for the outage and says why', async () => {
    reducedMotion(false)
    await renderView()
    fireEvent.change(slider(), { target: { value: '70' } })
    vi.useFakeTimers()
    act(() => { screen.getByRole('button', { name: 'Play the day' }).click() })
    act(() => { vi.advanceTimersByTime(2 * QUIET_SLOT_MS) })
    expect(Number((slider() as HTMLInputElement).value)).toBe(72) // 18:00, the outage starts
    expect(screen.getByText('Slow motion: grid outage')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(KEY_SLOT_MS - 50) })
    expect(Number((slider() as HTMLInputElement).value)).toBe(72) // still on screen
    act(() => { vi.advanceTimersByTime(100) })
    expect(Number((slider() as HTMLInputElement).value)).toBe(73)
  })

  it('changes the playback speed with the speed button', async () => {
    reducedMotion(false)
    await renderView()
    fireEvent.change(slider(), { target: { value: '0' } })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Playback speed 1×. Change to 2×' }))
    vi.useFakeTimers()
    act(() => { screen.getByRole('button', { name: 'Play the day' }).click() })
    act(() => { vi.advanceTimersByTime(1000) })
    expect(Number((slider() as HTMLInputElement).value)).toBe(Math.floor(1000 / (QUIET_SLOT_MS / 2)))
    expect(screen.getByRole('button', { name: 'Playback speed 2×. Change to 0.5×' })).toBeInTheDocument()
  })

  it('says what the sky is based on, and marks rain as an illustration', async () => {
    weatherMock.value = {
      date: '2024-07-02', available: true, source: 'processed', note: '',
      hours: Array.from({ length: 24 }, (_, hour) => ({ hour, cloud_cover_pct: 98, relative_humidity_pct: 95 })),
    }
    await renderView()
    expect(screen.getByText(/Sky at 12:00: 98 % cloud \(observed\)/)).toHaveTextContent('Rain is an illustration')
    weatherMock.value = null
  })

  it('shows the plan error instead of an endless spinner, with a way back to the day picker', async () => {
    const onChangeDay = vi.fn()
    render(<CampusView plan={null} theme="light" loading error="Could not reach the Gridpilot AI backend." onChangeDay={onChangeDay} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the Gridpilot AI backend.')
    expect(screen.queryByText(/Loading the day plan/)).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Change day' }))
    expect(onChangeDay).toHaveBeenCalledTimes(1)
  })

  it('offers Change day when there are no planning days', async () => {
    const onChangeDay = vi.fn()
    render(<CampusView plan={null} theme="light" onChangeDay={onChangeDay} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Change day' }))
    expect(onChangeDay).toHaveBeenCalledTimes(1)
  })

  it('shows which day and weight the view uses, and Change day hands over to the day picker', async () => {
    const onChangeDay = vi.fn()
    render(<CampusView plan={campusPlan()} theme="light" dayLabel="Demo day: monsoon" onChangeDay={onChangeDay} />)
    await screen.findByTestId('campus-canvas')
    expect(screen.getByText('2024-07-02 — Demo day: monsoon · weight 0.50')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Change day' }))
    expect(onChangeDay).toHaveBeenCalledTimes(1)
  })

  it('shows just the date when the day has no label', async () => {
    await renderView()
    expect(screen.getByText('2024-07-02 · weight 0.50')).toBeInTheDocument()
  })

  it('stops playing when the browser tab is hidden and stays paused when it returns', async () => {
    reducedMotion(false)
    await renderView()
    fireEvent.change(slider(), { target: { value: '0' } })
    vi.useFakeTimers()
    act(() => { screen.getByRole('button', { name: 'Play the day' }).click() })
    act(() => { vi.advanceTimersByTime(500) })
    const before = Number((slider() as HTMLInputElement).value)
    expect(before).toBeGreaterThan(0)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    act(() => { vi.advanceTimersByTime(3000) })
    expect(Number((slider() as HTMLInputElement).value)).toBe(before)
    expect(screen.getByRole('button', { name: 'Play the day' })).toBeInTheDocument()
    hidden.mockReturnValue(false)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    act(() => { vi.advanceTimersByTime(3000) })
    expect(Number((slider() as HTMLInputElement).value)).toBe(before)
    hidden.mockRestore()
  })

  it('keeps the mode and the selected building when the plan is refetched', async () => {
    const user = userEvent.setup()
    const { rerender } = await renderView()
    await user.click(screen.getByRole('button', { name: 'Without Gridpilot AI (grid only)' }))
    await user.click(listButton(/Residential Hall East/))
    rerender(<CampusView plan={null} theme="light" loading />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading the day plan')
    rerender(<CampusView plan={campusPlan()} theme="light" />)
    await screen.findByTestId('campus-canvas')
    expect(screen.getByRole('button', { name: 'Without Gridpilot AI (grid only)' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: 'Residential Hall East' })).toBeInTheDocument()
    expect(screen.getByTestId('campus-canvas')).toHaveAttribute('data-selected', 'hall-east')
  })

  it('returns focus to the list button when the panel closes even if the click did not focus the close button (Safari)', async () => {
    await renderView()
    fireEvent.click(listButton(/Residential Hall East/))
    ;(document.activeElement as HTMLElement | null)?.blur()
    fireEvent.click(screen.getByRole('button', { name: 'Close building details' }))
    expect(screen.queryByRole('region', { name: 'Residential Hall East' })).toBeNull()
    await waitFor(() => expect(listButton(/Residential Hall East/)).toHaveFocus())
  })

  it('disables Play and auto-rotate under reduced motion', async () => {
    reducedMotion(true)
    await renderView()
    expect(screen.getByRole('button', { name: 'Play the day' })).toBeDisabled()
    expect(screen.getByText(/Play is off because your device asks for reduced motion/)).toBeInTheDocument()
    expect(screen.getByTestId('campus-canvas')).toHaveAttribute('data-auto-rotate', 'false')
  })

  it('renders the static fallback without WebGL and keeps the building list and legend', async () => {
    vi.stubGlobal('WebGL2RenderingContext', undefined)
    render(<CampusView plan={campusPlan()} theme="dark" />)
    const img = screen.getByRole('img', { name: /Illustrative 3D model of the DIU campus/ })
    expect(img).toHaveAttribute('src', '/campus-fallback.webp')
    expect(screen.getByText(/3D view needs WebGL/)).toBeInTheDocument()
    expect(screen.queryByTestId('campus-canvas')).toBeNull()
    expect(within(list()).getAllByRole('button')).toHaveLength(BUILDINGS)
    expect(screen.getByRole('list', { name: 'Power status legend' })).toBeInTheDocument()
    await userEvent.setup().click(listButton(/DIU Central Jame Mosque/))
    expect(screen.getByRole('region', { name: 'DIU Central Jame Mosque' })).toBeInTheDocument()
  })

  describe('quality and phone behaviour', () => {
    const scrollSpy = vi.fn()
    beforeEach(() => {
      scrollSpy.mockClear()
      Element.prototype.scrollIntoView = scrollSpy
      hardware(8)
    })

    it('picks high quality on a wide, strong device and low on a phone width', async () => {
      mediaMatching()
      const wide = await renderView()
      expect(screen.getByTestId('campus-canvas')).toHaveAttribute('data-quality', 'high')
      wide.unmount()
      mediaMatching('640px')
      await renderView()
      expect(screen.getByTestId('campus-canvas')).toHaveAttribute('data-quality', 'low')
    })

    it('picks low quality on a weak CPU', async () => {
      mediaMatching()
      hardware(4)
      await renderView()
      expect(screen.getByTestId('campus-canvas')).toHaveAttribute('data-quality', 'low')
    })

    it('scrolls the building panel into view (smooth) when a building is picked from the list on a phone', async () => {
      mediaMatching('860px')
      const user = userEvent.setup()
      await renderView()
      await user.click(listButton(/Mosque/))
      const panel = document.querySelector('.campus-panel') as HTMLElement
      expect(scrollSpy).toHaveBeenCalledTimes(1)
      expect(scrollSpy.mock.instances[0]).toBe(panel)
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'nearest' })
    })

    it('scrolls instantly under reduced motion', async () => {
      mediaMatching('860px', 'reduce')
      const user = userEvent.setup()
      await renderView()
      await user.click(listButton(/Mosque/))
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'auto', block: 'nearest' })
    })

    it('does not scroll on a wide screen, nor when the building is picked in the scene, nor on close', async () => {
      mediaMatching()
      const user = userEvent.setup()
      await renderView()
      await user.click(listButton(/Mosque/))
      expect(scrollSpy).not.toHaveBeenCalled()
      mediaMatching('860px')
      await user.click(screen.getByRole('button', { name: 'scene: click mosque' }))
      await user.click(screen.getByRole('button', { name: 'scene: click ground' }))
      expect(scrollSpy).not.toHaveBeenCalled()
    })
  })
})

describe('CampusView source readout and compare switch', () => {
  beforeEach(() => { vi.stubGlobal('WebGL2RenderingContext', class {}) })

  const readout = () => within(screen.getByRole('list', { name: 'Power from each source' }))
    .getAllByRole('listitem').map((item) => item.textContent)

  it('shows the power from each source at the shown time, in both modes', async () => {
    await renderView() // opens at midday: grid and solar
    expect(readout()).toEqual(['Grid80.0 kW', 'Solar40.0 kW', 'Battery0.0 kW', 'Generator0.0 kW'])

    fireEvent.change(slider(), { target: { value: '72' } }) // the evening outage
    expect(readout()).toEqual(['Grid0.0 kW', 'Solar0.0 kW', 'Battery90.0 kW', 'Generator30.0 kW'])

    fireEvent.click(screen.getByRole('button', { name: 'Without Gridpilot AI (grid only)' }))
    expect(readout()).toEqual(['Grid0.0 kW', 'Solar0.0 kW', 'Battery0.0 kW', 'Generator0.0 kW'])
  })

  it('slides the selected pill under the compare switch', async () => {
    const restore = fakeLayout(80)
    try {
      await renderView()
      expect(screen.getByRole('group', { name: 'Compare the campus' })).toHaveAttribute('data-indicator', 'on')
    } finally { restore() }
  })
})
