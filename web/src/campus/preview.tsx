import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { PlanResponse } from '../api/client'
import '../App.css'
import { planFixture } from '../test/fixtures'
import { campusSlotState } from './campusState'
import CampusHero from './CampusHero'
import CampusView from './CampusView'
import CampusCanvas from './scene/CampusCanvas'
import { useWeather } from './weather'

// Dev-only page (web/campus-preview.html) for looking at and screenshotting the campus view before it has a tab.
// URL options: ?date=YYYY-MM-DD (the plan's date, for real sun times and that day's observed weather), ?slot=N (bare: the time, default 48 = 12:00), ?hero=1 (CampusHero full-screen), ?theme=dark&loading=1&quality=low|high&bare=1 (bare: only the 3D scene at midday in plan mode, full window, no UI; used to make the fallback image). The plan is a made-up but plausible day: solar around noon, an evening
// grid outage (18:00-20:00) that the plan covers with the battery and the generator.

const params = new URLSearchParams(window.location.search)

function previewPlan(): PlanResponse {
  const base = planFixture()
  const n = 96
  const s = base.plan.schedule
  const schedule = Object.fromEntries(Object.keys(s).map((k) => [k, Array<number>(n).fill(0)])) as typeof s
  const outage = Array<boolean>(n).fill(false)
  for (let i = 0; i < n; i++) {
    const h = i / 4
    const occupied = h >= 8 && h < 21
    schedule.base_load_kw[i] = occupied ? 150 + 40 * Math.sin(((h - 8) / 13) * Math.PI) : 70
    schedule.hvac_kw[i] = occupied ? 60 + 30 * Math.sin(((h - 8) / 13) * Math.PI) : 10
    schedule.ev_charge_kw[i] = h >= 9 && h < 12 ? 11 : 0
    const sun = h > 6 && h < 18 ? Math.sin(((h - 6) / 12) * Math.PI) : 0
    const demand = schedule.base_load_kw[i] + schedule.hvac_kw[i] + schedule.ev_charge_kw[i]
    schedule.solar_used_kw[i] = Math.min(demand * 0.75, 180 * sun)
    if (i >= 72 && i < 80) {
      outage[i] = true
      schedule.battery_discharge_kw[i] = demand * 0.7
      schedule.generator_kw[i] = demand * 0.3
    } else {
      schedule.grid_import_kw[i] = demand - schedule.solar_used_kw[i]
    }
    schedule.battery_soc_kwh[i] = 200
  }
  return { ...base, date: params.get('date') ?? base.date, plan: { ...base.plan, schedule }, signals: { ...base.signals, outage } }
}

const plan = previewPlan()

export default function Preview() {
  const [theme, setTheme] = useState<'light' | 'dark'>(params.get('theme') === 'dark' ? 'dark' : 'light')
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  if (params.get('hero')) {
    // ?hero=1: the landing-page hero full-screen; the 12 s story loop runs on its own.
    return <div style={{ width: '100vw', height: '100vh' }}><CampusHero plan={plan} theme={theme} /></div>
  }
  if (params.get('bare')) return <Bare theme={theme} />
  return <main style={{ maxWidth: 1360, margin: '0 auto', padding: '16px clamp(12px, 3vw, 28px) 32px' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
      <h1 style={{ margin: 0, fontSize: '1.2rem' }}>Campus view (dev preview)</h1>
      <button type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>Theme: {theme}</button>
    </div>
    <CampusView plan={params.get('loading') ? null : plan} loading={Boolean(params.get('loading'))} theme={theme}
      quality={params.get('quality') === 'low' ? 'low' : params.get('quality') === 'high' ? 'high' : undefined} />
  </main>
}

createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>)

function Bare({ theme }: { theme: 'light' | 'dark' }) {
  const quality = params.get('quality') === 'low' ? 'low' : 'high'
  const weather = useWeather(plan.date)
  const slot = Math.min(95, Math.max(0, Number(params.get('slot') ?? 48)))
  return <div style={{ width: '100vw', height: '100vh' }}>
    <CampusCanvas state={campusSlotState(plan, slot, 'plan')} theme={theme} quality={quality} date={plan.date} weather={weather} />
  </div>
}
