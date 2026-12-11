import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { PlanResponse } from '../api/client'
import { useReducedMotion } from '../hooks/useReducedMotion'
import BuildingPanel from './BuildingPanel'
import CampusFallback from './CampusFallback'
import CampusLegend from './CampusLegend'
import CampusSupply from './CampusSupply'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import CampusTimeline from './CampusTimeline'
import { campus } from './campusData'
import type { Quality } from './scene/geometry'
import { detectQuality } from './perf'
import { campusSlotState, slotCount, type CampusMode } from './campusState'
import StatusTag from './StatusTag'
import { STATUS_LABEL, buildingStatus } from './status'
import {
  MODE_LABEL, announcement, initialSlot, keyMoment, nextSlot, outageBlocks, outageLabel, slotDelayMs, type Speed,
} from './timeline'
import { useAnimating } from './useAnimating'
import { SceneBoundary, webglAvailable } from './webgl'
import './campus.css'
import { RAIN_NOTE, useWeather, weatherAt } from './weather'

const CampusCanvas = lazy(() => import('./scene/CampusCanvas'))

export interface CampusViewProps {
  /** The already-loaded day plan (PlanResponse from api/generated.ts, via api/client). */
  plan: PlanResponse | null
  theme: 'light' | 'dark'
  loading?: boolean
  /** Why there is no plan (failed request); shown instead of the loading state. */
  error?: string
  /** Label of the plan's day from the /days data, shown beside the date. */
  dayLabel?: string
  /** Opens the day picker (the dashboard's Today's plan tab). */
  onChangeDay?: () => void
  /** Force a quality tier; by default it follows the screen width, CPU cores and memory (see perf.ts). */
  quality?: Quality
}

const CAMPUS_CAPTION = "Illustrative model of the DIU campus · Gridpilot AI's planner on a campus-scale demo site · simulated energy data"

const MODES: CampusMode[] = ['grid-only', 'plan']
const ANNOUNCE_DELAY_MS = 450
/** The breakpoint (campus.css) where the building panel stacks under the 3D view. */
const STACKED_QUERY = '(max-width: 860px)'

export default function CampusView({ plan, theme, loading = false, error, dayLabel, onChangeDay, quality }: CampusViewProps) {
  // Mode and selection live here so they survive the view being replaced while a new plan loads.
  const [mode, setMode] = useState<CampusMode>('plan')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const changeDay = onChangeDay && <button type="button" className="campus-change-day" onClick={onChangeDay}>Change day</button>
  if (!plan) {
    return <section className="campus-view campus-view--empty" aria-label="Campus view">
      <div className="campus-empty" role={error ? undefined : 'status'}>
        {error
          ? <p className="warning" role="alert">{error}</p>
          : loading
            ? <><span className="campus-spinner" aria-hidden="true" />Loading the day plan…</>
            : 'No planning days available.'}
        {!loading || error ? changeDay : null}
      </div>
      <p className="campus-caption">{CAMPUS_CAPTION}</p>
    </section>
  }
  return <CampusLive plan={plan} theme={theme} quality={quality} dayLabel={dayLabel} changeDay={changeDay}
    mode={mode} setMode={setMode} selectedId={selectedId} setSelectedId={setSelectedId} />
}

interface CampusLiveProps {
  plan: PlanResponse
  theme: 'light' | 'dark'
  quality?: Quality
  dayLabel?: string
  changeDay: ReactNode
  mode: CampusMode
  setMode: (mode: CampusMode) => void
  selectedId: string | null
  setSelectedId: (id: string | null) => void
}

function CampusLive({ plan, theme, quality: forced, dayLabel, changeDay, mode, setMode, selectedId, setSelectedId }: CampusLiveProps) {
  const count = slotCount(plan)
  const reduced = useReducedMotion()
  const [webgl] = useState(webglAvailable)
  const [detected] = useState(() => detectQuality())
  const quality = forced ?? detected
  const [slotState, setSlotState] = useState({ plan, slot: initialSlot(count) })
  // A new plan (another day) starts again at midday.
  const slot = slotState.plan === plan ? Math.min(slotState.slot, count - 1) : initialSlot(count)
  const setSlot = useCallback((s: number) => setSlotState({ plan, slot: s }), [plan])
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<Speed>(1)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const listRefs = useRef(new Map<string, HTMLButtonElement>())
  const view = useRef<HTMLElement>(null)
  const stageWrap = useRef<HTMLDivElement>(null)
  const scrollToPanel = useRef(false)
  const modeIndicator = useSlidingIndicator()

  const state = useMemo(() => campusSlotState(plan, slot, mode), [plan, slot, mode])
  // Observed weather for the day drives the painted sky; the line under the day says what the sky is based on.
  const weather = useWeather(plan.date)
  const slotWeather = weatherAt(weather, Number(state.time.slice(0, 2)) * 60 + Number(state.time.slice(3, 5)))
  const outages = useMemo(() => outageBlocks(plan.signals.outage.slice(0, count))
    .map((b) => ({ ...b, label: outageLabel(plan, b) })), [plan, count])
  // Playback stops when the browser tab is hidden or the view is off screen (e.g. another dashboard tab); the user presses Play again.
  const animating = useAnimating(view, reduced)
  const isPlaying = playing && animating
  useEffect(() => {
    if (!animating) setPlaying(false)
  }, [animating])

  // Every slot of the day in this mode, so playback knows which moments to slow down for.
  const states = useMemo(() => Array.from({ length: count }, (_, i) => campusSlotState(plan, i, mode)), [plan, count, mode])
  const moment = keyMoment(states, slot)

  // Play: one slot at a time, stopping at the end of the day. Quiet slots pass quickly; the outage and moments
  // when the grid, battery or generator switch stay on screen longer (slotDelayMs), scaled by the speed button.
  // The timer reschedules itself and reads the latest slot states and speed from a ref, so a speed or mode
  // change applies from the next slot without restarting playback.
  const pacing = useRef({ states, slot, speed })
  useEffect(() => { pacing.current = { states, slot, speed } }, [states, slot, speed])
  useEffect(() => {
    if (!isPlaying) return
    let current = pacing.current.slot
    let id = 0
    const delay = (s: number) => slotDelayMs(pacing.current.states, s, pacing.current.speed)
    const tick = () => {
      const next = nextSlot(current, count)
      if (next === null) return
      current = next
      setSlotState({ plan, slot: next })
      id = window.setTimeout(tick, delay(next))
    }
    id = window.setTimeout(tick, delay(current))
    return () => window.clearTimeout(id)
  }, [isPlaying, plan, count])
  useEffect(() => {
    if (isPlaying && nextSlot(slot, count) === null) setPlaying(false)
  }, [isPlaying, slot, count])

  const togglePlay = () => {
    if (isPlaying) { setPlaying(false); return }
    if (nextSlot(slot, count) === null) setSlot(0)
    setPlaying(true)
  }

  // Polite announcements: settled slot/mode changes after a short pause; while playing only outage changes.
  const [spoken, setSpoken] = useState('')
  const lastOutage = useRef(state.outage)
  useEffect(() => {
    const text = announcement(state)
    if (isPlaying) {
      if (state.outage !== lastOutage.current) {
        lastOutage.current = state.outage
        setSpoken(text)
      }
      return
    }
    lastOutage.current = state.outage
    const id = window.setTimeout(() => setSpoken(text), ANNOUNCE_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [state, isPlaying])

  // On a stacked (phone/tablet) layout the panel sits below the 3D stage; bring it into view after a list pick.
  useEffect(() => {
    if (!scrollToPanel.current || !selectedId) return
    scrollToPanel.current = false
    if (!window.matchMedia?.(STACKED_QUERY).matches) return
    stageWrap.current?.querySelector('.campus-panel')
      ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' })
  }, [selectedId, reduced])

  const select = useCallback((id: string | null) => setSelectedId(id), [setSelectedId])
  // Focus goes back to the building's list button after the panel has unmounted (Safari does not focus
  // buttons on click, so the browser cannot be relied on to keep focus nearby).
  const restoreFocusTo = useRef<string | null>(null)
  useEffect(() => {
    if (selectedId !== null || !restoreFocusTo.current) return
    const button = listRefs.current.get(restoreFocusTo.current)
    restoreFocusTo.current = null
    button?.focus()
  }, [selectedId])
  const dismiss = useCallback((restoreFocus: boolean) => {
    if (!selectedId) return
    restoreFocusTo.current = restoreFocus ? selectedId : null
    setSelectedId(null)
  }, [selectedId, setSelectedId])
  const close = useCallback(() => dismiss(true), [dismiss])

  // Escape is handled on the campus view only, so it never fires while typing elsewhere (e.g. the chat box).
  const onViewKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && selectedId && !e.defaultPrevented) dismiss(true)
  }

  const selected = selectedId ? campus.buildings.find((b) => b.id === selectedId) ?? null : null
  const selectedState = selected ? state.buildings.find((b) => b.id === selected.id) ?? null : null
  const statusById = new Map(state.buildings.map((b) => [b.id, buildingStatus(b, state)]))
  const fallback = <CampusFallback />

  return <section className="campus-view" aria-label="Campus view" onKeyDown={onViewKeyDown} ref={view}>
    <div className="campus-daybar">
      <p className="campus-day">{plan.date}{dayLabel ? ` — ${dayLabel}` : ''} · weight {plan.weight.toFixed(2)}</p>
      {slotWeather && <p className="campus-weather">
        Sky at {state.time}: {Math.round(slotWeather.cloud * 100)} % cloud (observed){slotWeather.rain ? ` · ${RAIN_NOTE}` : ''}
      </p>}
      {changeDay}
    </div>
    <div className="campus-toolbar">
      <div ref={modeIndicator} className="segmented-control campus-mode" role="group" aria-label="Compare the campus">
        {MODES.map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
          {MODE_LABEL[m]}
        </button>)}
      </div>
      <p className="campus-summary" aria-hidden="true">
        {state.outage ? 'Grid outage · ' : ''}
        {state.buildings.filter((b) => b.powered).length} of {state.buildings.length} buildings powered
      </p>
    </div>

    <div className="campus-layout">
      <div className="campus-main">
        <div className="campus-stage-wrap" tabIndex={-1} ref={stageWrap}>
          <div className={`campus-stage${state.outage ? ' campus-stage--outage' : ''}`}>
            <span className={`campus-stage-chip${state.outage ? ' campus-stage-chip--outage' : ''}`} aria-hidden="true">
              {state.time}{state.outage ? ' · Grid outage' : ''}
            </span>
            {webgl
              ? <SceneBoundary fallback={fallback}>
                <Suspense fallback={<div className="campus-stage-loading">Loading the 3D campus…</div>}>
                  <CampusCanvas state={state} theme={theme} selectedId={selectedId} hoveredId={hoveredId}
                    onSelect={select} onHover={setHoveredId} autoRotate={isPlaying && !selectedId} quality={quality}
                    className="campus-canvas" date={plan.date} weather={weather} />
                </Suspense>
              </SceneBoundary>
              : fallback}
          </div>
          <CampusSupply supply={state.siteSupply} />
          {selected && selectedState && <BuildingPanel building={selected} state={selectedState} site={state}
            onClose={close} />}
        </div>
        <CampusTimeline count={count} slot={slot} time={state.time} outage={state.outage} outages={outages}
          playing={isPlaying} playDisabled={reduced} onChange={(s) => { setPlaying(false); setSlot(s) }}
          onTogglePlay={togglePlay} speed={speed} onSpeed={setSpeed} moment={isPlaying ? moment : null} />
      </div>

      <aside className="campus-side" aria-label="Campus details">
        <CampusLegend />
        <div className="campus-buildings">
          <h3 className="campus-heading" id="campus-buildings-title">Buildings</h3>
          <ul aria-label="Campus buildings">
            {campus.buildings.map((b) => {
              const status = statusById.get(b.id) ?? 'none'
              return <li key={b.id}>
                <button type="button" aria-pressed={selectedId === b.id}
                  ref={(el) => { if (el) listRefs.current.set(b.id, el); else listRefs.current.delete(b.id) }}
                  className={hoveredId === b.id ? 'is-hovered' : undefined}
                  onClick={() => {
                    scrollToPanel.current = selectedId !== b.id
                    setSelectedId(selectedId === b.id ? null : b.id)
                  }}
                  aria-label={`${b.name}: ${STATUS_LABEL[status]}`}>
                  <span className="campus-building-name">{b.name}</span>
                  <StatusTag status={status} />
                </button>
              </li>
            })}
          </ul>
        </div>
      </aside>
    </div>

    <p className="campus-caption">{CAMPUS_CAPTION}</p>
    <div className="campus-sr-only" aria-live="polite" aria-atomic="true">{spoken}</div>
  </section>
}
