import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from './api/client'
import type { ApiResult, DayInfo, PlanResponse, SlotOverride } from './api/client'
import PlanSummary from './components/PlanSummary'
import CloudEventPanel from './components/CloudEventPanel'
import OverridePanel from './components/OverridePanel'
import DemoGuide from './components/DemoGuide'
import WeightSlider from './components/WeightSlider'
import ExplainerPanel from './components/ExplainerPanel'
import type { AskRequest } from './components/ExplainerPanel'
import BacktestView from './components/BacktestView'
import TradeoffView from './components/TradeoffView'
import { PlanSkeleton } from './components/Skeleton'
import { createBacktestData } from './backtest/data'
import type { BacktestData } from './backtest/data'
import BrandLogo from './components/BrandLogo'
import SiteNav from './components/SiteNav'
import DotBackdrop from './components/DotBackdrop'
import ViewTabs from './components/ViewTabs'
import type { Tab } from './components/views'
import DaySelector from './components/DaySelector'
import { useDashboardMotion } from './hooks/useDashboardMotion'
import ThemeToggle from './components/ThemeToggle'
import { useDocumentTheme } from './hooks/useDocumentTheme'
import './App.css'
import './dashboard.css'

const CampusView = lazy(() => import('./campus/CampusView'))


type SolvedPlan = { response: PlanResponse; requestedWeight: number }

type PlanFailure = { date: string; weight: number; message: string }

function PlanPanel({ date, weight, onPlan, onFailure, source, onSeeLimits, onAskWhy, tuning }: { date: string; weight: number; onPlan: (plan: SolvedPlan) => void; onFailure: (failure: PlanFailure | null) => void; source: BacktestData; onSeeLimits: () => void; onAskWhy?: () => void; tuning: ReactNode }) {
  const request = useMemo(() => ({ date, w: weight }), [date, weight])
  const [state, setState] = useState<{
    request: typeof request
    result: ApiResult<PlanResponse>
    previousPlan: PlanResponse | null
  } | null>(null)

  useEffect(() => {
    if (!request.date) return
    let active = true
    const controller = new AbortController()
    const timer = setTimeout(() => {
      void api.plan(request, controller.signal).then((result) => {
        if (!active || (!result.ok && result.error.kind === 'aborted')) return
        if (result.ok) onPlan({ response: result.data, requestedWeight: request.w })
        onFailure(result.ok ? null : result.error.kind === 'aborted' ? null : { date: request.date, weight: request.w, message: result.error.message })
        setState((previous) => ({
          request, result,
          previousPlan: result.ok ? result.data : previous?.previousPlan ?? null,
        }))
      })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [request, onPlan, onFailure])

  const loading = !!date && state?.request !== request
  const plan = state?.previousPlan
  const error = !loading && state && !state.result.ok && state.result.error.kind !== 'aborted' ? state.result.error : null
  return <>
    <p className="sr-only" role="status" aria-live="polite">
      {loading ? `Checking the new plan…${plan ? ` Showing previous plan: ${plan.date}.` : ''}` : ''}
    </p>
    {loading && !plan && <p aria-hidden="true">Loading plan…</p>}
    {error && <p className="warning" role="alert">{error.message}</p>}
    {error && plan && <p className="muted">Showing previous plan: {plan.date}.</p>}
    {date ? <section aria-label="Plan results" aria-busy={loading} className={loading || error ? 'plan-results is-stale' : 'plan-results'}>
      {plan ? <PlanSummary plan={plan} source={source} selectedDate={date} onSeeLimits={onSeeLimits} onAskWhy={onAskWhy} tuning={tuning} checking={loading} stale={!!error} />
        : <>{loading && <PlanSkeleton />}{tuning}</>}
    </section> : tuning}
  </>
}

const hashTab = (): Tab => window.location.hash === '#tradeoff' ? 'tradeoff' : window.location.hash === '#campus' ? 'campus' : ['#backtest', '#limits'].includes(window.location.hash) ? 'backtest' : 'plan'
const planDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export default function App() {
  const [backtestData] = useState(createBacktestData)
  const [tabs, setTabs] = useState(() => {
    const tab = hashTab()
    return { tab, visited: new Set<Tab>(['plan', tab]), limitsRequest: window.location.hash === '#limits' ? 1 : 0 }
  })
  const shell = useRef<HTMLDivElement>(null)
  const theme = useDocumentTheme()
  useDashboardMotion(shell, tabs.tab)
  const [days, setDays] = useState<ApiResult<DayInfo[]> | null>(null)
  const [selectedDate, setSelectedDate] = useState('')
  const [weight, setWeight] = useState(0.5)
  const [shownPlan, setShownPlan] = useState<SolvedPlan | null>(null)
  const [planFailure, setPlanFailure] = useState<PlanFailure | null>(null)
  const [demoStep, setDemoStep] = useState<number | null>(null)
  const [askRequest, setAskRequest] = useState<AskRequest>(() => ({ count: window.location.hash === '#ask' ? 1 : 0 }))
  const [cloudOpen, setCloudOpen] = useState(false)
  const [cloudDemo, setCloudDemo] = useState(0)
  const cloudCooldown = useRef(0)
  const overrideCooldown = useRef(0)
  const demoToggle = useRef<HTMLButtonElement>(null)
  const currentPlan = shownPlan?.response.date === selectedDate && shownPlan.requestedWeight === weight ? shownPlan.response : null
  const campusError = days && !days.ok && days.error.kind !== 'aborted' ? days.error.message
    : planFailure?.date === selectedDate && planFailure.weight === weight ? planFailure.message : undefined
  const selectedDay = days?.ok ? days.data.find((day) => day.date === selectedDate) : undefined

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#ask') setAskRequest(({ count }) => ({ count: count + 1 }))
      setTabs((previous) => {
        const tab = hashTab()
        return { tab, visited: new Set([...previous.visited, tab]), limitsRequest: window.location.hash === '#limits' ? previous.limitsRequest + 1 : 0 }
      })
    }
    window.addEventListener('hashchange', syncHash)
    return () => window.removeEventListener('hashchange', syncHash)
  }, [])

  function selectTab(tab: Tab) {
    setTabs((previous) => ({ tab, visited: new Set([...previous.visited, tab]), limitsRequest: 0 }))
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${tab === 'plan' ? '' : `#${tab}`}`)
  }

  function seeLimits() {
    setTabs((previous) => ({ tab: 'backtest', visited: new Set([...previous.visited, 'backtest' as const]), limitsRequest: previous.limitsRequest + 1 }))
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#limits`)
  }

  function askWhy(overrides?: SlotOverride[]) {
    setAskRequest(({ count }) => ({ count: count + 1, question: 'Why is this plan not safe to execute?', overrides }))
  }

  function goDemoStep(step: number) {
    setDemoStep(step)
    if (step === 0) {
      if (days?.ok && days.data.some(day => day.date === '2024-07-02')) setSelectedDate('2024-07-02')
      setWeight(0.5)
    }
    if (step === 5) seeLimits()
    else selectTab('plan')
    if (step === 3) {
      setCloudDemo(value => value + 1)
      setCloudOpen(true)
    }
  }

  function closeDemo() {
    setDemoStep(null)
    demoToggle.current?.focus()
  }

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    void api.days(controller.signal).then((response) => {
      if (!active || (!response.ok && response.error.kind === 'aborted')) return
      if (!response.ok) {
        setDays(response)
        return
      }
      const available = response.data.days
      setSelectedDate(available.find((day) => day.date === '2024-07-02')?.date ?? available[0]?.date ?? '')
      setDays({ ok: true, data: available })
    })
    return () => { active = false; controller.abort() }
  }, [])

  // The cost-vs-carbon control sits inside the plan, beside the energy chart, so the plan's numbers and chart stay in
  // view while it moves.
  const tuning = <div className="plan-tuning">
    <WeightSlider value={weight} onChange={setWeight} />
    <button type="button" className="limits-link" onClick={() => selectTab('tradeoff')}>See the trade-off curve</button>
  </div>

  return (
    <div className="app-shell" ref={shell}>
      <DotBackdrop place="dashboard" />
      <SiteNav className="dashboard-nav"
        below={demoStep !== null && <DemoGuide step={demoStep} onStep={goDemoStep} onClose={closeDemo} onPareto={() => selectTab('tradeoff')} />}>
        <ThemeToggle />
        <button type="button" ref={demoToggle} className="nav-pill demo-toggle" aria-pressed={demoStep !== null}
          onClick={() => { if (demoStep === null) goDemoStep(0); else closeDemo() }}>Demo mode</button>
        <span className="nav-pill nav-pill--live"><span className="replay-dot" aria-hidden="true" />Historical replay</span>
      </SiteNav>
      <div className="page-body container-wrap">
        <div className="page-title">
          <h1>Dispatch dashboard</h1>
          <p>Dhaka commercial microgrid · 1,000 kWh battery · 96 slots of 15 min</p>
        </div>
        <p className="honesty-strip">
          <svg className="strip-icon" viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
          </svg>
          <span>Synthetic load, simulated PV, synthetic outages. Historical replay.</span>
        </p>
        <div className="dash-layout">
          <aside className="dash-sidebar" aria-label="Dashboard navigation">
            <ViewTabs active={tabs.tab} onSelect={selectTab} />
            <DaySelector days={days} selectedDate={selectedDate} onChange={setSelectedDate} />
          </aside>
          <main className="dash-main">
          <div role="tabpanel" id="plan-panel" aria-labelledby="plan-tab" hidden={tabs.tab !== 'plan'} tabIndex={0}>
          <div className="workspace">
            <section className="panel schedule-panel" aria-labelledby="schedule-title">
              <div className="panel-heading">
                <h2 id="schedule-title">{selectedDate ? `Plan for ${planDateFormat.format(new Date(selectedDate))}` : 'Plan'}</h2>
              </div>
              {!days && <PlanSkeleton />}
              <PlanPanel date={selectedDate} weight={weight} onPlan={setShownPlan} onFailure={setPlanFailure} source={backtestData} onSeeLimits={seeLimits} onAskWhy={() => askWhy()} tuning={tuning} />
            </section>
          </div>
          <CloudEventPanel key={`cloud-${selectedDate}-${weight}-${cloudDemo}`} date={selectedDate} weight={weight} cooldown={cloudCooldown} open={cloudOpen} onOpenChange={setCloudOpen} />
          <OverridePanel key={`overrides-${selectedDate}-${weight}`} date={selectedDate} weight={weight} cooldown={overrideCooldown} baseline={currentPlan} source={backtestData} onSeeLimits={seeLimits} onAskWhy={askWhy} />
          </div>
          <div role="tabpanel" id="campus-panel" aria-labelledby="campus-tab" hidden={tabs.tab !== 'campus'} tabIndex={0}>
            {tabs.visited.has('campus') && <Suspense fallback={<div className="campus-loading"><p role="status" className="skeleton-status">Loading the 3D campus…</p><PlanSkeleton /></div>}>
              <CampusView plan={currentPlan} theme={theme} error={campusError} dayLabel={selectedDay?.label}
                onChangeDay={() => selectTab('plan')}
                loading={!days || (days.ok && days.data.length > 0 && !currentPlan && !campusError)} />
            </Suspense>}
          </div>
          <div role="tabpanel" id="tradeoff-panel" aria-labelledby="tradeoff-tab" hidden={tabs.tab !== 'tradeoff'} tabIndex={0}>
            {tabs.visited.has('tradeoff') && <TradeoffView date={selectedDate} days={days?.ok ? days.data : []} weight={weight}
              active={tabs.tab === 'tradeoff'} onDateChange={setSelectedDate} onUseSetting={(value) => { setWeight(value); selectTab('plan') }} />}
          </div>
          <div role="tabpanel" id="backtest-panel" aria-labelledby="backtest-tab" hidden={tabs.tab !== 'backtest'} tabIndex={0}>
            {tabs.visited.has('backtest') && <BacktestView source={backtestData} limitsRequest={tabs.tab === 'backtest' ? tabs.limitsRequest : 0} onSeeLimits={seeLimits} />}
          </div>
          </main>
        </div>
      </div>
      <ExplainerPanel demoAsk={demoStep === 4} askRequest={askRequest} date={selectedDate} weight={currentPlan?.weight ?? weight} requestedWeight={weight} />
      <footer className="site-footer">
        <div className="container-wrap">
          <div className="footer-summary">
            <BrandLogo tone="light" className="footer-lockup" />
            <p>Dhaka commercial microgrid</p>
            <p>Simulated data · 2024 replay</p>
            <a className="footer-home" href="/">Home</a>
          </div>
          <p className="footer-bottom">Gridpilot AI · Site time: Asia/Dhaka</p>
        </div>
      </footer>
    </div>
  )
}
