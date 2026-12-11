import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { days, planFixture } from './test/fixtures'
import { backtestDaysFixture } from './test/backtestFixture'
import { fakeLayout } from './test/layout'

// The real view is lazy and pulls in three.js; jsdom never imports it.
vi.mock('./campus/CampusView', () => ({
  default: (props: { plan: { date: string } | null; theme: string; loading?: boolean; error?: string; dayLabel?: string; onChangeDay?: () => void }) =>
    <div data-testid="campus-stub" data-date={props.plan?.date ?? ''} data-theme={props.theme} data-loading={String(Boolean(props.loading))}
      data-error={props.error ?? ''} data-day-label={props.dayLabel ?? ''}>
      <button type="button" onClick={props.onChangeDay}>stub: change day</button>
    </div>,
}))

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function mockApi(plan = planFixture(), dayList = days) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.includes('/backtest/days')) return json(backtestDaysFixture())
    if (url.endsWith('/days')) return json(dayList)
    if (url.endsWith('/plan')) return json(plan)
    throw new Error(`Unexpected URL: ${url}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function planWithOutage(overrides?: Parameters<typeof planFixture>[0]) {
  const plan = planFixture(overrides)
  plan.signals.outage.fill(true, 72, 80)
  plan.plan.schedule.solar_used_kw[72] = 1
  plan.plan.schedule.battery_discharge_kw[73] = 1
  plan.plan.schedule.generator_kw[74] = 1
  return plan
}

describe('schedule dashboard', () => {
  it('links the header logo and footer Home link to the home page', async () => {
    mockApi()
    render(<App />)
    const nav = screen.getByRole('banner')
    expect(within(nav).getByRole('link', { name: 'Gridpilot AI home' })).toHaveAttribute('href', '/')
    expect(within(nav).queryByRole('link', { name: 'Home' })).toBeNull()
    expect(within(nav).getByText('Historical replay').closest('a, button')).toBeNull()
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(within(footer).getByText('Simulated data · 2024 replay')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Dispatch dashboard' })).toBeInTheDocument()
    expect(screen.getByText('Dhaka commercial microgrid · 1,000 kWh battery · 96 slots of 15 min')).toBeInTheDocument()
    await screen.findByText('152,703')
  })

  it('moves between the views with the arrow keys, up and down as well as left and right', async () => {
    mockApi()
    render(<App />)
    await screen.findByText('152,703')
    const tab = (name: string) => screen.getByRole('tab', { name })
    fireEvent.keyDown(tab("Today's plan"), { key: 'ArrowDown' })
    expect(tab('Campus 3D')).toHaveAttribute('aria-selected', 'true')
    expect(tab('Campus 3D')).toHaveFocus()
    fireEvent.keyDown(tab('Campus 3D'), { key: 'ArrowUp' })
    fireEvent.keyDown(tab("Today's plan"), { key: 'ArrowUp' })
    expect(tab('Backtest results')).toHaveAttribute('aria-selected', 'true')
  })

  it('puts the planning day beside the views, not in a card of its own above the plan', async () => {
    mockApi()
    render(<App />)
    const sidebar = screen.getByRole('complementary', { name: 'Dashboard navigation' })
    expect(within(sidebar).getByRole('tablist', { name: 'Gridpilot AI views' })).toBeInTheDocument()
    expect(await within(sidebar).findByRole('combobox', { name: 'Planning day' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Daily overview' })).toBeNull()
  })

  it('slides the selected pill under the view tabs', async () => {
    const restore = fakeLayout(80)
    try {
      mockApi()
      render(<App />)
      await screen.findByText('152,703')
      expect(screen.getByRole('tablist', { name: 'Gridpilot AI views' })).toHaveAttribute('data-indicator', 'on')
    } finally { restore() }
  })

  it('gives the schedule its own workspace and renders the floating chat outside the tab layout', async () => {
    mockApi()
    const { container } = render(<App />)
    await screen.findByText('152,703')
    const workspace = container.querySelector('.workspace')!
    expect(workspace.children).toHaveLength(1)
    expect(within(workspace as HTMLElement).getByRole('region', { name: 'Plan for 2 Jul 2024' })).toBeVisible()
    const results = screen.getByRole('region', { name: 'Plan results' })
    const slider = screen.getByRole('slider', { name: 'Cost vs carbon' })
    // The slider sits inside the plan, after the KPI tiles and before the energy chart, so both stay in view.
    expect(results).toContainElement(slider)
    const kpis = within(results).getByText('Planned cost · BDT').closest('dl')!
    expect(kpis.compareDocumentPosition(slider) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const energy = within(results).getByRole('region', { name: 'Energy supply and demand chart' })
    expect(slider.compareDocumentPosition(energy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open plan explainer' }))
    expect(screen.getByRole('dialog').closest('[role="tabpanel"]')).toBeNull()
    expect(screen.getByRole('dialog').parentElement).toBe(document.body)
  })

  it('loads labelled days, selects the demo day and requests its plan at w=0.5', async () => {
    const fetchMock = mockApi()
    render(<App />)
    const picker = await screen.findByRole('combobox', { name: 'Planning day' })
    expect(within(picker).getByRole('option', { name: '2024-07-01 — Ordinary workday' })).toBeInTheDocument()
    expect(within(picker).getByRole('option', { name: '2024-07-02 — Demo day: monsoon' })).toBeInTheDocument()
    expect(picker).toHaveValue('2024-07-02')
    expect(await screen.findByText('152,703')).toBeInTheDocument()
    expect(screen.getByText('9,093')).toBeInTheDocument()
    expect(screen.getByText('Optimal plan')).toBeInTheDocument()
    const safety = screen.getByText('Safe to execute · no grid outage on this day').closest('.plan-status')!
    expect(safety).toBeInTheDocument()
    expect(safety.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:8000/plan', expect.objectContaining({
      method: 'POST', body: '{"date":"2024-07-02","w":0.5}',
    }))
    expect(screen.getByText('Synthetic load, simulated PV, synthetic outages. Historical replay.')).toBeInTheDocument()
  })

  it('keeps full planning day labels in the options and selected title', async () => {
    const user = userEvent.setup()
    const label = 'Monsoon planning day with synthetic load, simulated PV, and synthetic outages'
    mockApi(planFixture(), { ...days, days: days.days.map((day) => (
      day.demo ? { ...day, label } : day
    )) })
    render(<App />)
    const picker = await screen.findByRole('combobox', { name: 'Planning day' })
    const fullLabel = `2024-07-02 — ${label}`
    expect(within(picker).getByRole('option', { name: fullLabel })).toBeInTheDocument()
    expect(picker).toHaveAttribute('title', fullLabel)
    await user.selectOptions(picker, '2024-07-01')
    expect(picker).toHaveAttribute('title', '2024-07-01 — Ordinary workday')
    expect(screen.getByRole('heading', { level: 2, name: 'Plan for 1 Jul 2024' })).toBeInTheDocument()
  })

  it('renders both real charts, limits, legends and focusable API totals', async () => {
    const plan = planFixture({ cached: true })
    plan.plan.totals.generator_hours = 2
    mockApi(plan)
    const { container } = render(<App />)
    const cost = await screen.findByText('152,703')
    expect(cost.closest('[tabindex="0"]')).toHaveTextContent('Planned cost · BDT')
    expect(screen.getByText('9,093').closest('[tabindex="0"]')).toHaveTextContent('Planned CO₂ · kg')
    expect(screen.getByText('2.0').closest('[tabindex="0"]')).toHaveTextContent('h')
    expect(screen.getByText('Saved plan')).toBeInTheDocument()
    const energy = screen.getByRole('region', { name: 'Energy supply and demand chart' })
    expect(energy).toHaveAccessibleDescription(/Forecast: trained model$/)
    const battery = screen.getByRole('region', { name: 'Battery state of charge chart' })
    await waitFor(() => expect(energy.querySelectorAll('.recharts-area')).toHaveLength(4))
    expect(energy.querySelector('.recharts-line')).toBeInTheDocument()
    expect(battery.querySelector('.recharts-line')).toBeInTheDocument()
    expect(within(battery).getByText('Min')).toBeInTheDocument()
    expect(within(battery).getByText('Max')).toBeInTheDocument()
    expect(screen.getByText('Grid outage')).toBeInTheDocument()
    expect(screen.getByText('Peak tariff')).toBeInTheDocument()
    expect(container.querySelectorAll('svg.recharts-surface')).toHaveLength(2)
    for (const chart of [energy, battery]) {
      const ticks = chart.querySelectorAll('.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value')
      expect(ticks.length).toBeGreaterThan(0)
      for (const tick of ticks) expect(tick.textContent).toMatch(/^-?[\d,.]+$/)
    }
  })

  it('shows every source and charging-inclusive demand with units through keyboard tooltips', async () => {
    const user = userEvent.setup()
    const plan = planFixture()
    plan.plan.schedule.solar_used_kw.fill(1)
    plan.plan.schedule.battery_discharge_kw.fill(2)
    plan.plan.schedule.grid_import_kw.fill(3)
    plan.plan.schedule.generator_kw.fill(4)
    plan.plan.schedule.base_load_kw.fill(7)
    plan.plan.schedule.battery_charge_kw.fill(3)
    plan.plan.schedule.battery_soc_kwh.fill(25)
    mockApi(plan)
    render(<App />)
    await screen.findByText('152,703')
    const chart = await screen.findByRole('application', { name: 'Energy in kW' })
    act(() => chart.focus())
    await user.keyboard('{ArrowRight}')
    const energy = screen.getByRole('region', { name: 'Energy supply and demand chart' })
    for (const value of ['1.0 kW', '2.0 kW', '3.0 kW', '4.0 kW', '10.0 kW']) {
      expect(await within(energy).findByText(value)).toBeInTheDocument()
    }
    const battery = screen.getByRole('region', { name: 'Battery state of charge chart' })
    expect(await within(battery).findByText('25 kWh')).toBeInTheDocument()
  })

  it('shades separate peak windows and full outage slots in both charts', async () => {
    const plan = planFixture()
    plan.signals.outage[0] = true
    plan.signals.outage[95] = true
    plan.signals.tariff_bdt_per_kwh[1] = 10
    plan.signals.tariff_bdt_per_kwh[3] = 10
    mockApi(plan)
    render(<App />)
    await screen.findByText('152,703')
    const energy = screen.getByRole('region', { name: 'Energy supply and demand chart' })
    const battery = screen.getByRole('region', { name: 'Battery state of charge chart' })
    await waitFor(() => expect(energy.querySelectorAll('.recharts-reference-area-rect')).toHaveLength(4))
    expect(battery.querySelectorAll('.recharts-reference-area-rect')).toHaveLength(2)
    for (const area of energy.querySelectorAll('.recharts-reference-area-rect')) {
      expect(Number(area.getAttribute('width'))).toBeGreaterThan(0)
    }
  })

  it('shows an unsafe plan prominently even without backend banners', async () => {
    mockApi(planFixture({ safe: false }))
    render(<App />)
    const warning = await screen.findByRole('alert')
    expect(warning).toHaveTextContent('NOT SAFE TO EXECUTE')
    expect(warning).toHaveTextContent('Diagnostic only')
    expect(warning).toHaveTextContent('The planner did not confirm every hard constraint for this plan.')
    const safety = screen.getByText('NOT SAFE TO EXECUTE · see the failed check above').closest('.plan-status')!
    expect(safety).toBeInTheDocument()
    expect(safety.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('DIAGNOSTIC ONLY - NOT SAFE TO EXECUTE')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Energy supply and demand chart' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /execute|run plan/i })).not.toBeInTheDocument()
  })

  it('leads with the safe outage verdict and keeps the settled KPI chips and savings', async () => {
    mockApi(planWithOutage())
    render(<App />)
    const results = await screen.findByRole('region', { name: 'Plan results' })
    const verdict = await within(results).findByText('Safe to execute · covers the 18:00–20:00 grid outage with solar, battery and generator')
    const kpis = within(results).getByText('Planned cost · BDT').closest('dl')!
    expect(verdict.compareDocumentPosition(kpis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const comparison = within(results).getByRole('region', { name: 'Baseline vs Gridpilot AI, same day' })
    expect(await within(comparison).findByText('Gridpilot AI saves 20 BDT (20.0 % lower cost)')).toBeVisible()
    expect(within(comparison).queryByText(/Shown for reference only/)).not.toBeInTheDocument()
    expect(within(kpis).getByText('152,703').closest('.kpi-tile')).toHaveClass('kpi-tile--featured')
    expect(within(kpis).getByText('20.0% lower')).toBeVisible()
    expect(within(kpis).getByText('About the same')).toBeVisible()
    expect(within(kpis).getByText('Carried by solar, battery and generator')).toBeVisible()
  })

  it('names the Risk checks once and shows unsafe plan numbers as diagnostics', async () => {
    const first = 'Battery reserve fell below the required margin.'
    const second = 'Planned supply fell short during the outage.'
    const plan = planWithOutage({ banners: [first, 'Planner warning'] })
    plan.plan.risk = { ok: false, reasons: [first, second] }
    mockApi(plan)
    render(<App />)
    const warning = await screen.findByRole('alert', { name: 'Plan warnings' })
    const heading = within(warning).getByRole('heading', { name: 'NOT SAFE TO EXECUTE' })
    expect(heading.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(within(warning).getByText('Failed safety checks:')).toBeVisible()
    expect(within(warning).getAllByText(first)).toHaveLength(1)
    expect(within(warning).getByText(second)).toBeVisible()
    const notes = within(warning).getByText('All planner notes (1)')
    expect(notes.closest('details')).not.toHaveAttribute('open')
    expect(within(warning).getByText('Planner warning')).not.toBeVisible()
    const results = screen.getByRole('region', { name: 'Plan results' })
    const comparison = within(results).getByRole('region', { name: 'Baseline vs Gridpilot AI, same day' })
    expect(await within(comparison).findByRole('table')).toBeVisible()
    expect(within(comparison).getByRole('cell', { name: '80' })).toBeVisible()
    expect(within(comparison).getByText('Shown for reference only. This plan is not safe to execute.')).toBeVisible()
    expect(comparison).not.toHaveTextContent(/Gridpilot AI (saves|costs)/)
    expect(within(results).getByText('152,703').closest('.kpi-tile')).not.toHaveClass('kpi-tile--featured')
    expect(results.querySelector('.kpi-delta')).not.toBeInTheDocument()
    expect(within(results).getAllByText('Not compared: this plan is not safe to execute')).toHaveLength(2)
    expect(within(results).getByText('Planned supply, not verified safe: solar, battery and generator')).toBeVisible()
    expect(within(results).queryByText('Optimal plan')).not.toBeInTheDocument()
    expect(within(results).getByRole('region', { name: 'Energy supply and demand chart' }).closest('.diagnostic-charts')).toBeInTheDocument()
  })

  it('reports the planner status if the unsafe plan has no Risk reasons', async () => {
    const plan = planFixture({ safe: false })
    plan.plan.status = 'infeasible'
    mockApi(plan)
    render(<App />)
    expect(await screen.findByText("Failed check: the planner returned status 'infeasible'.")).toBeVisible()
  })

  it('opens Ask why with the unsafe plan question focused and unsent', async () => {
    const fetchMock = mockApi(planFixture({ safe: false }))
    render(<App />)
    const askWhy = await screen.findByRole('button', { name: 'Ask why' })
    fireEvent.click(askWhy)
    const dialog = screen.getByRole('dialog')
    const composer = within(dialog).getByRole('textbox', { name: 'Ask about the plan' })
    expect(composer).toHaveValue('Why is this plan not safe to execute?')
    expect(composer).toHaveFocus()
    fireEvent.change(composer, { target: { value: 'A different question' } })
    askWhy.focus()
    fireEvent.click(askWhy)
    expect(composer).toHaveValue('Why is this plan not safe to execute?')
    expect(composer).toHaveFocus()
    expect(fetchMock.mock.calls.some(([url]) => url.endsWith('/explain'))).toBe(false)
  })

  it('shows all backend banners and forecast/signal fallback notes', async () => {
    mockApi(planFixture({ banners: ['Planner warning'],
      forecast_source: 'sample',
      forecast_fallback: { used: true, note: 'FALLBACK forecast: sample data', fields: null },
      signal_fallback: { used: true, note: 'FALLBACK signal: analog day', fields: null },
    }))
    render(<App />)
    const warning = await screen.findByRole('alert')
    expect(warning).toHaveTextContent('Planner warning')
    expect(warning).toHaveTextContent('FALLBACK forecast: sample data')
    expect(warning).toHaveTextContent('FALLBACK signal: analog day')
    expect(within(warning).getByText('FALLBACK signal: analog day')).toBeVisible()
    expect(within(warning).queryByText(/All planner notes/)).not.toBeInTheDocument()
    expect(screen.getByText('Forecast: fallback (sample)')).toBeInTheDocument()
  })

  it('uses the first day if the demo day is absent', async () => {
    mockApi(planFixture(), { ...days, days: [days.days[0]] })
    render(<App />)
    await screen.findByText('152,703')
    expect(screen.getByRole('combobox')).toHaveValue('2024-07-01')
  })

  it('handles an empty day list without requesting a plan', async () => {
    const fetchMock = mockApi(planFixture(), { ...days, days: [] })
    render(<App />)
    expect(await screen.findByText('No planning days available.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Plan' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shows loading then backend startup instructions on network failure', async () => {
    let rejectFetch!: (reason: Error) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise((_, reject) => { rejectFetch = reject })))
    render(<App />)
    const sidebar = screen.getByRole('complementary', { name: 'Dashboard navigation' })
    expect(within(sidebar).getByRole('status')).toHaveTextContent('Loading days')
    await act(async () => rejectFetch(new TypeError('Failed to fetch')))
    expect(await screen.findByRole('alert')).toHaveTextContent('uvicorn energy_brain.api.app:app --reload --port 8000')
  })

  it('shows plan errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/days') ? json(days)
      : json({ detail: { code: 'forecast_unavailable', message: 'Forecast unavailable', retry_after_s: null } }, 503)))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Forecast unavailable')
  })

  it('keeps the previous chart dimmed until the next day arrives', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi()
    render(<App />)
    await screen.findByText('152,703')
    let resolveNext!: (response: Response) => void
    const originalHandler = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url: string) => url.endsWith('/plan')
      ? new Promise<Response>((resolve) => { resolveNext = resolve })
      : originalHandler(url))
    await user.selectOptions(screen.getByRole('combobox'), '2024-07-01')
    expect(screen.getByText('152,703')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Plan results' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('region', { name: 'Energy supply and demand chart' })).toBeInTheDocument()
    const schedule = screen.getByRole('region', { name: 'Plan for 1 Jul 2024' })
    expect(within(schedule).getByRole('status')).toHaveTextContent('Checking the new plan… Showing previous plan: 2024-07-02.')
    expect(screen.getByText(/Showing previous plan: 2024-07-02/)).toBeInTheDocument()
    const next = planFixture({ date: '2024-07-01' })
    next.plan.totals.cost_bdt = 321.123
    await waitFor(() => expect(resolveNext).toBeDefined())
    await act(async () => resolveNext(json(next)))
    expect(await screen.findByText('321')).toBeInTheDocument()
    expect(screen.queryByText('152,703')).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Plan results' })).toHaveAttribute('aria-busy', 'false')
  })

  it('ignores an old response after the user switches days', async () => {
    const user = userEvent.setup()
    let resolveOld!: (response: Response) => void
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/days')) return json(days)
      if (JSON.parse(String(init?.body)).date === '2024-07-02') {
        return new Promise<Response>((resolve) => { resolveOld = resolve })
      }
      const next = planFixture()
      next.plan.totals.cost_bdt = 321.123
      return json(next)
    }))
    render(<App />)
    await waitFor(() => expect(resolveOld).toBeDefined())
    await user.selectOptions(screen.getByRole('combobox'), '2024-07-01')
    await screen.findByText('321')
    await act(async () => resolveOld(json(planFixture({ safe: false }))))
    expect(screen.queryByText('152,703')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})


const honestNote = 'Cost and CO₂ trade off only a little on this site because grid emissions per kWh stay constant. The plan changes mostly between Cleanest and about 26% cost weight. Beyond that, it stays the cheapest plan.'

describe('cost and carbon control', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  async function start() {
    render(<App />)
    await act(async () => {})
    await act(async () => { await vi.advanceTimersByTimeAsync(250) })
    return screen.getByRole('slider', { name: 'Cost vs carbon' })
  }

  async function tick(ms = 250) {
    await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  }

  it('keeps the plan live region mounted before the first request and shows the first-load skeleton', async () => {
    mockApi()
    render(<App />)
    const initialSchedule = screen.getByRole('region', { name: 'Plan' })
    const status = within(initialSchedule).getByRole('status')
    expect(status).toBeEmptyDOMElement()
    await act(async () => {})
    const schedule = screen.getByRole('region', { name: 'Plan for 2 Jul 2024' })
    expect(within(schedule).getByRole('status')).toBe(status)
    expect(status).toHaveTextContent('Checking the new plan…')
    expect(within(schedule).getByTestId('plan-skeleton')).toBeVisible()
    expect(within(schedule).getByText('Loading plan…')).toBeVisible()
    await tick()
    expect(status).toBeEmptyDOMElement()
  })

  it('shows accessible endpoints, current meaning and the honest note', async () => {
    mockApi()
    const slider = await start()
    expect(slider).toHaveValue('0.5')
    expect(slider).toHaveAttribute('aria-valuetext', 'Balance: 50% cost · 50% CO₂ (Balanced)')
    expect(screen.getByText('Balance: 50% cost · 50% CO₂ (Balanced)')).toBeInTheDocument()
    expect(slider).toHaveAttribute('min', '0')
    expect(slider).toHaveAttribute('max', '1')
    expect(slider).toHaveAttribute('step', '0.05')
    expect(screen.getByText('Cleanest')).toBeInTheDocument()
    expect(screen.getByText('Cheapest')).toBeInTheDocument()
    expect(screen.getByText(honestNote)).toBeInTheDocument()
    expect(screen.queryByText(/Solved at/)).not.toBeInTheDocument()
    fireEvent.change(slider, { target: { value: '0.3' } })
    expect(slider).toHaveAttribute('aria-valuetext', 'Balance: 30% cost · 70% CO₂ (weighted toward lower CO₂)')
    expect(screen.getByText('Balance: 30% cost · 70% CO₂ (weighted toward lower CO₂)')).toBeInTheDocument()
    fireEvent.change(slider, { target: { value: '0.7' } })
    expect(slider).toHaveAttribute('aria-valuetext', 'Balance: 70% cost · 30% CO₂ (weighted toward lower cost)')
    for (const [value, balance] of [['0.4', '40% cost · 60% CO₂'], ['0.5', '50% cost · 50% CO₂'], ['0.6', '60% cost · 40% CO₂']]) {
      fireEvent.change(slider, { target: { value } })
      expect(slider).toHaveAttribute('aria-valuetext', `Balance: ${balance} (Balanced)`)
    }
    fireEvent.change(slider, { target: { value: '0' } })
    expect(slider).toHaveAttribute('aria-valuetext', 'Balance: 0% cost · 100% CO₂ (Cleanest)')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(slider).toHaveAttribute('aria-valuetext', 'Balance: 100% cost · 0% CO₂ (Cheapest)')
  })

  it('debounces quick changes to the last weight and keeps it when the day changes', async () => {
    const fetchMock = mockApi()
    const slider = await start()
    fireEvent.change(slider, { target: { value: '0.1' } })
    await tick(100)
    fireEvent.change(slider, { target: { value: '0.2' } })
    await tick(100)
    fireEvent.change(slider, { target: { value: '0.3' } })
    await tick(249)
    expect(fetchMock.mock.calls.filter(([url]) => !url.includes('/backtest/'))).toHaveLength(2)
    expect(screen.getByText('152,703')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Plan results' })).toHaveClass('is-stale')
    await tick(1)
    expect(fetchMock.mock.calls.filter(([url]) => !url.includes('/backtest/'))).toHaveLength(3)
    expect(fetchMock).toHaveBeenLastCalledWith('http://localhost:8000/plan', expect.objectContaining({
      body: '{"date":"2024-07-02","w":0.3}',
    }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2024-07-01' } })
    await tick()
    expect(slider).toHaveValue('0.3')
    expect(fetchMock).toHaveBeenLastCalledWith('http://localhost:8000/plan', expect.objectContaining({
      body: '{"date":"2024-07-01","w":0.3}',
    }))
  })

  it.each([true, false])('keeps the plan grid in place while replacing the previous verdict (safe=%s)', async (safe) => {
    const fetchMock = mockApi(planFixture({ safe }))
    const slider = await start()
    const results = screen.getByRole('region', { name: 'Plan results' })
    const schedule = screen.getByRole('region', { name: 'Plan for 2 Jul 2024' })
    const liveStatus = schedule.querySelector('.sr-only[role="status"][aria-live="polite"]')
    expect(liveStatus).toBeInTheDocument()
    expect(liveStatus).toBeEmptyDOMElement()
    const kpis = results.querySelector('.summary-cards')
    let resolveNext!: (response: Response) => void
    const originalHandler = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(url => url.endsWith('/plan')
      ? new Promise<Response>(resolve => { resolveNext = resolve })
      : originalHandler(url))

    fireEvent.change(slider, { target: { value: '1' } })
    await tick()
    const verdict = within(results).getByText('Checking the new plan…')
    expect(verdict).toBeVisible()
    expect(verdict.closest('[role="status"], [aria-live]')).toBeNull()
    expect(results.querySelector('.plan-status')).not.toHaveTextContent(/safe to execute/i)
    expect(liveStatus).toHaveTextContent('Checking the new plan… Showing previous plan: 2024-07-02.')
    expect(results.previousElementSibling).toBe(liveStatus)
    expect(within(schedule).queryByText(/Loading plan…/)).not.toBeInTheDocument()
    expect(results.querySelector('.summary-cards')).toBe(kpis)
    expect(within(results).getByRole('slider', { name: 'Cost vs carbon' })).toBe(slider)

    await act(async () => resolveNext(json(planFixture({ weight: 1, weight_requested: 1 }))))
    expect(within(results).getByText('Safe to execute · no grid outage on this day')).toBeVisible()
    expect(within(results).queryByText('Checking the new plan…')).not.toBeInTheDocument()
    expect(liveStatus).toBeEmptyDOMElement()
    expect(results).toHaveAttribute('aria-busy', 'false')
  })

  it('aborts the in-flight request and ignores an old response even if fetch resolves after abort', async () => {
    let resolveOld!: (response: Response) => void
    let oldSignal!: AbortSignal
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/days')) return json(days)
      if (JSON.parse(String(init?.body)).w === 0.5) {
        oldSignal = init?.signal as AbortSignal
        return new Promise<Response>((resolve) => { resolveOld = resolve })
      }
      const next = planFixture({ weight: 0.3, weight_requested: 0.3 })
      next.plan.totals.cost_bdt = 321.123
      return json(next)
    }))
    const slider = await start()
    fireEvent.change(slider, { target: { value: '0.3' } })
    await tick()
    expect(oldSignal.aborted).toBe(true)
    expect(screen.getByText('321')).toBeInTheDocument()
    await act(async () => resolveOld(json(planFixture({ safe: false }))))
    expect(screen.getByText('321')).toBeInTheDocument()
    expect(screen.queryByText('152,703')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('stays busy when returning to a previously solved weight during another request', async () => {
    const fetchMock = mockApi()
    const slider = await start()
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}))
    fireEvent.change(slider, { target: { value: '0.3' } })
    await tick()
    fireEvent.change(slider, { target: { value: '0.5' } })
    expect(screen.getByRole('region', { name: 'Plan results' })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('152,703')).toBeInTheDocument()
  })

  it('shows the solved API weight and cache tag when the backend rounds the request', async () => {
    mockApi(planFixture({ weight: 0.31, weight_requested: 0.305, cached: true }))
    await start()
    expect(screen.getByText('Solved at 31% cost weight')).toBeInTheDocument()
    expect(screen.getByText('Saved plan')).toBeInTheDocument()
  })

  it('retains the previous plan on error and lets the slider recover', async () => {
    const fetchMock = mockApi()
    const slider = await start()
    fetchMock.mockImplementation(async () => json({ detail: { code: 'unavailable', message: 'Try again' } }, 503))
    fireEvent.change(slider, { target: { value: '0.2' } })
    await tick()
    expect(screen.getByRole('alert')).toHaveTextContent('Try again')
    expect(screen.getByText('152,703')).toBeInTheDocument()
    expect(slider).toBeEnabled()
    const next = planFixture({ weight: 0.3, weight_requested: 0.3 })
    next.plan.totals.cost_bdt = 321.123
    fetchMock.mockImplementation(async () => json(next))
    fireEvent.change(slider, { target: { value: '0.3' } })
    await tick()
    await tick(350)
    expect(screen.getByText('321')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('withdraws the previous safety verdict after a failed solve and restores it on success', async () => {
    const fetchMock = mockApi(planWithOutage())
    const slider = await start()
    const results = screen.getByRole('region', { name: 'Plan results' })
    const previousVerdict = 'Safe to execute · covers the 18:00–20:00 grid outage with solar, battery and generator'
    const uncheckedVerdict = 'New setting not checked · the plan below is the previous one'
    expect(within(results).getByText(previousVerdict)).toBeVisible()

    const originalHandler = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async url => url.endsWith('/plan')
      ? json({ detail: { code: 'solver_error', message: 'Plan service is down.' } }, 500)
      : originalHandler(url))
    fireEvent.change(slider, { target: { value: '0.2' } })
    await tick()

    expect(screen.getByRole('alert')).toHaveTextContent('Plan service is down.')
    expect(screen.getByText('Showing previous plan: 2024-07-02.')).toBeVisible()
    expect(results).toHaveClass('is-stale')
    expect(within(results).queryByText(/^Safe to execute/)).not.toBeInTheDocument()
    expect(within(results).getByText(uncheckedVerdict)).toBeVisible()

    fetchMock.mockImplementation(async url => url.endsWith('/plan')
      ? json(planFixture({ weight: 1, weight_requested: 1 }))
      : originalHandler(url))
    fireEvent.change(slider, { target: { value: '1' } })
    await tick()

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(within(results).queryByText(uncheckedVerdict)).not.toBeInTheDocument()
    expect(within(results).getByText('Safe to execute · no grid outage on this day')).toBeVisible()
  })

  it('keeps exact API formatting immediately available while totals are enhanced', async () => {
    const initial = planFixture()
    Object.assign(initial.plan.totals, { cost_bdt: 100.125, co2_kg: 20.875, generator_hours: 2.2 })
    const fetchMock = mockApi(initial)
    const slider = await start()
    const next = planFixture()
    Object.assign(next.plan.totals, { cost_bdt: 200.625, co2_kg: 10.125, generator_hours: 1.1 })
    fetchMock.mockImplementation(async () => json(next))
    fireEvent.change(slider, { target: { value: '0.3' } })
    await tick()
    const cards = screen.getByText('Planned cost · BDT').closest('dl')!
    expect(within(cards).getByText('201')).toBeInTheDocument()
    expect(within(cards).getByText('10')).toBeInTheDocument()
    expect(within(cards).getByText('1.1')).toBeInTheDocument()
  })

  it('shows new totals immediately with reduced motion', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
    const fetchMock = mockApi()
    const slider = await start()
    const next = planFixture()
    Object.assign(next.plan.totals, { cost_bdt: 321.123, co2_kg: 12.75, generator_hours: 2.25 })
    fetchMock.mockImplementation(async () => json(next))
    fireEvent.change(slider, { target: { value: '0.3' } })
    await tick()
    expect(screen.getByText('321')).toBeInTheDocument()
    expect(screen.getByText('13')).toBeInTheDocument()
    expect(screen.getByText('2.3')).toBeInTheDocument()
  })

  it('finishes totals and chart transitions when reduced motion is enabled during an update', async () => {
    const listeners = new Set<() => void>()
    const media = {
      matches: false,
      addEventListener: (_event: string, listener: () => void) => { listeners.add(listener) },
      removeEventListener: (_event: string, listener: () => void) => { listeners.delete(listener) },
    }
    vi.stubGlobal('matchMedia', vi.fn(() => media))
    const initial = planFixture()
    initial.plan.schedule.solar_used_kw.fill(1)
    initial.plan.schedule.battery_soc_kwh.fill(0.2)
    const fetchMock = mockApi(initial)
    const slider = await start()
    await tick(350)
    const next = planFixture()
    Object.assign(next.plan.totals, { cost_bdt: 321.123, co2_kg: 12.75, generator_hours: 2.25 })
    next.plan.schedule.solar_used_kw.fill(3)
    next.plan.schedule.grid_import_kw.fill(4)
    next.plan.schedule.battery_soc_kwh.fill(0.8)
    fetchMock.mockImplementation(async () => json(next))
    fireEvent.change(slider, { target: { value: '0.3' } })
    await tick()
    await tick(100)
    const energy = screen.getByRole('region', { name: 'Energy supply and demand chart' })
    const battery = screen.getByRole('region', { name: 'Battery state of charge chart' })
    const paths = () => [
      energy.querySelector('.recharts-area-area')?.getAttribute('d'),
      battery.querySelector('.recharts-line-curve')?.getAttribute('d'),
    ]
    const intermediate = paths()
    // The exact total stays accessible throughout the decorative animation.
    expect(screen.getByText('321')).toBeInTheDocument()
    act(() => {
      media.matches = true
      listeners.forEach((listener) => listener())
    })
    expect(screen.getByText('321')).toBeInTheDocument()
    expect(screen.getByText('13')).toBeInTheDocument()
    expect(screen.getByText('2.3')).toBeInTheDocument()
    const finished = paths()
    expect(finished.every(Boolean)).toBe(true)
    expect(finished[0]).not.toEqual(intermediate[0])
    expect(finished[1]).not.toEqual(intermediate[1])
    await tick(350)
    expect(paths()).toEqual(finished)
  })

  it('never displays cancellation as a network or response error', async () => {
    const fetchMock = mockApi()
    const slider = await start()
    fetchMock.mockRejectedValue(new DOMException('Cancelled', 'AbortError'))
    fireEvent.change(slider, { target: { value: '0' } })
    await tick()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('152,703')).toBeInTheDocument()
  })
})

describe('campus tab', () => {
  afterEach(() => { window.history.replaceState(null, '', '/') })

  it('lists Campus 3D second, opens it by click, sets #campus and hands the shown plan to the lazy view', async () => {
    mockApi()
    render(<App />)
    await screen.findByText('152,703')
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(["Today's plan", 'Campus 3D', 'Trade-off', 'Backtest results'])
    expect(screen.queryByTestId('campus-stub')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Campus 3D' }))
    expect(window.location.hash).toBe('#campus')
    const stub = await screen.findByTestId('campus-stub')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'campus-tab')
    expect(stub).toHaveAttribute('data-date', '2024-07-02')
    expect(stub).toHaveAttribute('data-loading', 'false')
    expect(['light', 'dark']).toContain(stub.getAttribute('data-theme'))
  })

  it('opens from the #campus hash, and arrow keys move between Plan, Campus and Trade-off', async () => {
    window.history.replaceState(null, '', '/#campus')
    mockApi()
    render(<App />)
    expect(screen.getByRole('tab', { name: 'Campus 3D' })).toHaveAttribute('aria-selected', 'true')
    await screen.findByTestId('campus-stub')
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Campus 3D' }), { key: 'ArrowLeft' })
    expect(screen.getByRole('tab', { name: "Today's plan" })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('tab', { name: "Today's plan" }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Campus 3D' })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Campus 3D' }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Trade-off' })).toHaveAttribute('aria-selected', 'true')
  })

  it('follows the page theme and keeps the view mounted when switching away', async () => {
    mockApi()
    render(<App />)
    await screen.findByText('152,703')
    fireEvent.click(screen.getByRole('tab', { name: 'Campus 3D' }))
    const stub = await screen.findByTestId('campus-stub')
    const before = stub.getAttribute('data-theme')
    fireEvent.click(screen.getByRole('button', { name: /Switch to (dark|light) theme/ }))
    await waitFor(() => expect(screen.getByTestId('campus-stub')).not.toHaveAttribute('data-theme', before!))
    fireEvent.click(screen.getByRole('tab', { name: "Today's plan" }))
    expect(screen.getByTestId('campus-stub')).toBeInTheDocument()
  })

  it('passes the day label and lets the view switch to the Today\'s plan tab to change day', async () => {
    mockApi()
    render(<App />)
    await screen.findByText('152,703')
    fireEvent.click(screen.getByRole('tab', { name: 'Campus 3D' }))
    const stub = await screen.findByTestId('campus-stub')
    expect(stub).toHaveAttribute('data-day-label', 'Demo day: monsoon')
    fireEvent.click(screen.getByRole('button', { name: 'stub: change day' }))
    expect(screen.getByRole('tab', { name: "Today's plan" })).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('')
  })

  it('passes a failed /plan request to the view as an error instead of leaving it loading', async () => {
    window.history.replaceState(null, '', '/#campus')
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/backtest/days')) return json(backtestDaysFixture())
      if (url.endsWith('/days')) return json(days)
      if (url.endsWith('/plan')) return json({ detail: { code: 'boom', message: 'Plan service is down.' } }, 500)
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    await waitFor(() => expect(screen.getByTestId('campus-stub')).toHaveAttribute('data-error', expect.stringMatching(/\S/)))
    expect(screen.getByTestId('campus-stub')).toHaveAttribute('data-loading', 'false')
  })
})
