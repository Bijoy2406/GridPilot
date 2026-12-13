import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlanResponse } from '../api/client'
import type { Report } from '../backtest/data'
import { backtestFixture } from '../test/backtestFixture'
import { planFixture } from '../test/fixtures'
import { homeFacts } from './homeFacts'
import type { HomeData } from './useHomeData'
import HomePage from './HomePage'
import { peakWindow } from './sections/peakWindow'

const data: { value: HomeData } = { value: { status: 'loading', plan: null, facts: null, error: null } }
vi.mock('./useHomeData', () => ({ HOME_WEIGHT: 0.5, useHomeData: () => data.value }))
vi.mock('../campus/CampusHero', () => ({ default: () => <div data-testid="campus-hero" /> }))

function outagePlan(): PlanResponse {
  const base = planFixture()
  const outage = [...base.signals.outage]
  for (let i = 72; i < 80; i++) outage[i] = true
  const tariff = base.signals.tariff_bdt_per_kwh.map((_, i) => (i >= 68 && i < 92 ? 12 : 8))
  return { ...base, signals: { ...base.signals, outage, tariff_bdt_per_kwh: tariff } }
}

function ready(): HomeData {
  const plan = outagePlan()
  return { status: 'ready', plan, facts: homeFacts(plan, backtestFixture() as unknown as Report, 'Demo day, 2 Jul 2024'), error: null }
}

function media(reduced: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: reduced && query.includes('reduce'), media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList)
}

const sections = () => Array.from(document.querySelectorAll<HTMLElement>('main section'))
const proof = () => screen.getByRole('region', { name: 'The proof' })

let scroll: ReturnType<typeof vi.fn>
beforeEach(() => {
  scroll = vi.fn()
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: scroll })
  data.value = ready()
})
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

describe('HomePage', () => {
  it('renders all six sections in order with headings', () => {
    render(<HomePage />)
    const headings = sections().map((s) => within(s).getAllByRole('heading')[0])
    const names = [
      'Keep the lights on. Cut the energy bill.',
      'The problem: power cuts and peak prices',
      'What Gridpilot AI does',
      'The proof',
      'Business model',
      'See it live',
    ]
    expect(headings).toHaveLength(names.length)
    headings.forEach((heading, i) => expect(heading).toHaveAccessibleName(names[i]))
    expect(screen.getByText('AI energy planner for factories, hospitals and campuses')).toBeInTheDocument()
    expect(screen.getByText(/Gridpilot AI plans solar, battery, grid and generator for tomorrow/)).toBeInTheDocument()
    expect(screen.getByText('Simulated factory data · historical replay · illustrative model of the DIU campus')).toBeInTheDocument()
    expect(screen.getByText('Built for the International AI Builders Congress 2026, hosted by Daffodil International University')).toBeInTheDocument()
  })

  it('preserves the hero heading text with eight words in reveal order', () => {
    render(<HomePage />)
    const name = 'Keep the lights on. Cut the energy bill.'
    const heading = screen.getByRole('heading', { level: 1, name })

    expect(heading.textContent?.replace(/\s+/g, ' ').trim()).toBe(name)
    const words = heading.querySelectorAll<HTMLSpanElement>('span.home-mask-word')
    expect(Array.from(words, (word) => word.style.getPropertyValue('--i'))).toEqual([
      '0', '1', '2', '3', '4', '5', '6', '7',
    ])
  })

  it('wraps each word of the problem heading and preserves its full text', () => {
    render(<HomePage />)
    const name = 'The problem: power cuts and peak prices'
    const heading = screen.getByRole('heading', { level: 2, name })

    expect(heading.textContent).toBe(name)
    const words = heading.querySelectorAll<HTMLSpanElement>(':scope > span.home-title-word')
    expect(Array.from(words, (word) => word.textContent)).toEqual(name.split(' '))
    words.forEach((word, index) => {
      expect(word.style.getPropertyValue('--i')).toBe(String(index))
    })
  })

  it('proof numbers equal homeFacts output', () => {
    const { facts } = data.value
    render(<HomePage />)
    const box = within(proof())
    const powered = facts!.buildingsPoweredInOutage!
    expect(box.getByText(`${powered.plan} of ${powered.total}`)).toBeInTheDocument()
    expect(box.getByText(`${powered.gridOnly} of ${powered.total}`)).toBeInTheDocument()
    expect(box.getByText(facts!.dayCostBdt)).toBeInTheDocument()
    expect(box.getByText(facts!.dayCo2Kg)).toBeInTheDocument()
    expect(box.getByText(facts!.generatorHours)).toBeInTheDocument()
    for (const row of [...facts!.yearCostVsBaseline, ...facts!.yearCo2VsBaseline]) {
      expect(box.getAllByText(`${row.percent} ${row.direction}`).length).toBeGreaterThan(0)
    }
    // A worse result keeps its real direction and neutral styling, never a "win" colour.
    const worse = box.getAllByText('0.3 % higher')[0]
    expect(worse).toHaveClass('home-change--neutral')
    expect(box.getAllByText('20.0 % lower')[0]).toHaveClass('home-change--good')
    expect(box.getByText('Historical replay of 2024 on simulated factory data')).toBeInTheDocument()
    expect(box.getByText('Across all of 2024')).toBeInTheDocument()
    // The outage and peak windows come from the plan, not hard-coded text.
    expect(screen.getAllByText(facts!.outageWindow!).length).toBeGreaterThan(0)
    expect(screen.getByText('17:00–23:00')).toBeInTheDocument()
  })

  it('sets the document title to the product name', () => {
    render(<HomePage />)
    expect(document.title).toBe('Gridpilot AI')
  })

  it('shows settled chips alongside the dated demo totals', () => {
    data.value.facts!.dayDeltas = {
      cost: { text: '9.5% lower', versus: 'vs solar-first rule (settled)', tone: 'good', direction: 'down' },
      co2: { text: '10.0% higher', versus: 'vs solar-first rule (settled)', tone: 'bad', direction: 'up' },
    }
    render(<HomePage />)
    const box = within(proof())
    expect(box.getByRole('heading', { name: 'Demo day, 2 Jul 2024' })).toBeInTheDocument()
    expect(box.getByText('9.5% lower')).toHaveClass('home-change--good')
    expect(box.getByText('10.0% higher')).toHaveClass('home-change--bad')
    expect(box.getByText('Compared with the solar-first rule on this day (settled).')).toBeInTheDocument()
  })

  it('shows no numbers when the backend fails', async () => {
    const facts = ready().facts!
    data.value = { status: 'error', plan: null, facts: null, error: 'API unreachable. Start the backend.' }
    render(<HomePage />)
    expect(screen.getAllByText('Live data unavailable').length).toBeGreaterThanOrEqual(5)
    const text = proof().textContent ?? ''
    expect(text).not.toMatch(/\d+ of \d+/)
    expect(text).not.toContain(facts.dayCostBdt)
    expect(text).not.toMatch(/%/)
    expect(document.body.textContent).not.toMatch(/\d\d:\d\d/)
    expect(document.body.textContent).not.toContain('unreachable')
    expect(await screen.findByTestId('campus-hero')).toBeInTheDocument()
  })

  it('shows skeletons and no numbers while loading', () => {
    data.value = { status: 'loading', plan: null, facts: null, error: null }
    render(<HomePage />)
    expect(document.querySelectorAll('.home-skeleton').length).toBeGreaterThanOrEqual(5)
    expect(screen.queryByText('Live data unavailable')).not.toBeInTheDocument()
    expect(proof().textContent ?? '').not.toMatch(/\d+ of \d+|%|BDT|\d,\d/)
    expect(document.body.textContent).not.toMatch(/\d\d:\d\d/)
  })

  it('keeps day facts when only the year replay is unavailable', () => {
    const plan = outagePlan()
    const facts = homeFacts(plan, null, 'Demo day: monsoon')
    data.value = { status: 'ready', plan, facts, error: null }
    render(<HomePage />)
    const box = within(proof())
    const powered = facts!.buildingsPoweredInOutage!
    expect(box.getByText(`${powered.plan} of ${powered.total}`)).toBeInTheDocument()
    expect(box.getByText(facts!.dayCostBdt)).toBeInTheDocument()
    expect(box.getAllByText('Live data unavailable')).toHaveLength(1)
    expect(box.queryByRole('table')).not.toBeInTheDocument()
    expect(box.queryByText(/%/)).not.toBeInTheDocument()
  })

  it('reveals a section when its heading intersects', () => {
    type Notify = (entries: Pick<IntersectionObserverEntry, 'target' | 'isIntersecting'>[]) => void
    const observers: { callback: Notify; options?: IntersectionObserverInit; targets: Element[] }[] = []
    vi.stubGlobal('IntersectionObserver', class {
      private readonly targets: Element[] = []

      constructor(callback: Notify, options?: IntersectionObserverInit) {
        observers.push({ callback, options, targets: this.targets })
      }

      observe(target: Element) { this.targets.push(target) }
      unobserve() {}
      disconnect() {}
    })
    render(<HomePage />)

    const reveal = observers.find(({ options }) => options?.threshold === 0 && options.rootMargin === '0px 0px -10% 0px')
    expect(reveal?.targets).toEqual([
      screen.getByRole('heading', { level: 1 }),
      ...screen.getAllByRole('heading', { level: 2 }),
    ])

    const problemHeading = screen.getByRole('heading', { level: 2, name: 'The problem: power cuts and peak prices' })
    reveal?.callback([{ target: problemHeading, isIntersecting: true }])

    expect(document.getElementById('problem')).toHaveAttribute('data-seen')
    expect(document.getElementById('solution')).not.toHaveAttribute('data-seen')
  })

  it('renders without IntersectionObserver', () => {
    const original = globalThis.IntersectionObserver
    Reflect.deleteProperty(globalThis, 'IntersectionObserver')
    try {
      render(<HomePage />)
      expect(document.querySelector('.home')).not.toHaveClass('home--motion')
      expect(sections()).toHaveLength(6)
    } finally {
      Object.defineProperty(globalThis, 'IntersectionObserver', { configurable: true, writable: true, value: original })
    }
  })

  it('dashboard buttons link to /dashboard', () => {
    render(<HomePage />)
    const links = screen.getAllByRole('link', { name: /dashboard/i })
    expect(links.length).toBeGreaterThanOrEqual(3)
    for (const link of links) expect(link).toHaveAttribute('href', '/dashboard')
    expect(screen.getByRole('link', { name: 'Ask the AI why' })).toHaveAttribute('href', '/dashboard#ask')
  })

  it('presenter keys move between sections', () => {
    render(<HomePage />)
    const all = sections()
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }))
    expect(scroll.mock.contexts.at(-1)).toBe(all[1])
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(scroll.mock.contexts.at(-1)).toBe(all[2])
    fireEvent.keyDown(window, { key: 'End' })
    expect(scroll.mock.contexts.at(-1)).toBe(all[5])
    expect(document.querySelector('.home')).toHaveAttribute('data-slide', 'live')
    fireEvent.click(screen.getByRole('button', { name: 'Go to section: The proof' }))
    expect(scroll.mock.contexts.at(-1)).toBe(all[3])
    expect(document.querySelector('.home')).toHaveAttribute('data-slide', 'proof')
    expect(screen.getByRole('button', { name: 'Go to section: The proof' })).toHaveAttribute('aria-current', 'step')
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(scroll.mock.contexts.at(-1)).toBe(all[1])
  })

  it('reduced motion disables smooth scrolling', () => {
    media(true)
    render(<HomePage />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'auto' }))
    expect(document.querySelector('.home')).not.toHaveClass('home--motion')
  })

  it('no technical terms in visible text', () => {
    media(false)
    for (const state of [ready(), { status: 'error', plan: null, facts: null, error: 'API down' } as HomeData]) {
      data.value = state
      const { unmount } = render(<HomePage />)
      const text = document.body.textContent ?? ''
      for (const banned of [/\bMILP\b/i, /quantile/i, /LightGBM/i, /\bagents?\b/i, /optimi[sz]er/i, /\bAPI\b/]) {
        expect(text).not.toMatch(banned)
      }
      unmount()
    }
  })
})

describe('peakWindow', () => {
  it('returns the highest-tariff window from the plan', () => {
    expect(peakWindow(outagePlan())).toBe('17:00–23:00')
  })

  it('returns null without a plan', () => {
    expect(peakWindow(null)).toBeNull()
  })

  it('returns null when the tariff is flat', () => {
    const base = planFixture()
    const flat = { ...base, signals: { ...base.signals, tariff_bdt_per_kwh: base.signals.tariff_bdt_per_kwh.map(() => 8) } }
    expect(peakWindow(flat)).toBeNull()
  })
})
