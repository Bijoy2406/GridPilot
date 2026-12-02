import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { PlanResponse } from '../api/client'
import { useReducedMotion } from '../hooks/useReducedMotion'
import BuildingPanel from './BuildingPanel'
import CampusFallback from './CampusFallback'
import CampusLegend from './CampusLegend'
import CampusTimeline from './CampusTimeline'
import { campus } from './campusData'
import type { Quality } from './scene/geometry'
import { detectQuality } from './perf'
import { campusSlotState, slotCount, type CampusMode } from './campusState'
import StatusTag from './StatusTag'
import { STATUS_LABEL, buildingStatus } from './status'
import {
  MODE_LABEL, announcement, initialSlot, nextSlot, outageBlocks, outageLabel, playIntervalMs,
} from './timeline'
import './campus.css'

const CampusCanvas = lazy(() => import('./scene/CampusCanvas'))

export interface CampusViewProps {
  /** The already-loaded day plan (PlanResponse from api/generated.ts, via api/client). */
  plan: PlanResponse | null
  theme: 'light' | 'dark'
  loading?: boolean
  /** Force a quality tier; by default it follows the screen width, CPU cores and memory (see perf.ts). */
  quality?: Quality
}

const CAMPUS_CAPTION = "Illustrative model of the DIU campus · GridPilot's planner on a campus-scale demo site · simulated energy data"

const MODES: CampusMode[] = ['grid-only', 'plan']
const ANNOUNCE_DELAY_MS = 450
/** The breakpoint (campus.css) where the building panel stacks under the 3D view. */
const STACKED_QUERY = '(max-width: 860px)'

function webglAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.WebGL2RenderingContext !== 'undefined'
}

/** Falls back to the static picture if the WebGL scene fails to start (lost context, driver blocklist). */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export default function CampusView({ plan, theme, loading = false, quality }: CampusViewProps) {
  if (!plan) {
    return <section className="campus-view campus-view--empty" aria-label="Campus view">
      <div className="campus-empty" role="status">
        {loading
          ? <><span className="campus-spinner" aria-hidden="true" />Loading the day plan…</>
          : 'Choose a day to see which campus buildings have power, slot by slot.'}
      </div>
      <p className="campus-caption">{CAMPUS_CAPTION}</p>
    </section>
  }
  return <CampusLive plan={plan} theme={theme} quality={quality} />
}

function CampusLive({ plan, theme, quality: forced }: { plan: PlanResponse; theme: 'light' | 'dark'; quality?: Quality }) {
  const count = slotCount(plan)
  const reduced = useReducedMotion()
  const [webgl] = useState(webglAvailable)
  const [detected] = useState(() => detectQuality())
  const quality = forced ?? detected
  const [mode, setMode] = useState<CampusMode>('plan')
  const [slotState, setSlotState] = useState({ plan, slot: initialSlot(count) })
  // A new plan (another day) starts again at midday.
  const slot = slotState.plan === plan ? Math.min(slotState.slot, count - 1) : initialSlot(count)
  const setSlot = useCallback((s: number) => setSlotState({ plan, slot: s }), [plan])
  const [playing, setPlaying] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const listRefs = useRef(new Map<string, HTMLButtonElement>())
  const stageWrap = useRef<HTMLDivElement>(null)
  const scrollToPanel = useRef(false)

  const state = useMemo(() => campusSlotState(plan, slot, mode), [plan, slot, mode])
  const outages = useMemo(() => outageBlocks(plan.signals.outage.slice(0, count))
    .map((b) => ({ ...b, label: outageLabel(plan, b) })), [plan, count])
  const isPlaying = playing && !reduced

  // Play: one slot per tick, stopping at the end of the day.
  useEffect(() => {
    if (!isPlaying) return
    const id = window.setInterval(() => {
      setSlotState((prev) => {
        const current = prev.plan === plan ? prev.slot : initialSlot(count)
        return { plan, slot: nextSlot(current, count) ?? current }
      })
    }, playIntervalMs(count))
    return () => window.clearInterval(id)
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

  const select = useCallback((id: string | null) => setSelectedId(id), [])
  // Focus moves back to the building's list button when the panel is dismissed from inside it (or by Escape).
  const dismiss = useCallback((restoreFocus: boolean) => {
    if (!selectedId) return
    const button = listRefs.current.get(selectedId)
    setSelectedId(null)
    if (restoreFocus) button?.focus()
  }, [selectedId])
  const close = useCallback(() => dismiss(Boolean(document.activeElement?.closest('.campus-panel'))), [dismiss])

  // Escape is handled on the campus view only, so it never fires while typing elsewhere (e.g. the chat box).
  const onViewKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && selectedId && !e.defaultPrevented) dismiss(true)
  }

  const selected = selectedId ? campus.buildings.find((b) => b.id === selectedId) ?? null : null
  const selectedState = selected ? state.buildings.find((b) => b.id === selected.id) ?? null : null
  const statusById = new Map(state.buildings.map((b) => [b.id, buildingStatus(b, state)]))
  const fallback = <CampusFallback />

  return <section className="campus-view" aria-label="Campus view" onKeyDown={onViewKeyDown}>
    <div className="campus-toolbar">
      <div className="segmented-control campus-mode" role="group" aria-label="Compare the campus">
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
                    className="campus-canvas" />
                </Suspense>
              </SceneBoundary>
              : fallback}
          </div>
          {selected && selectedState && <BuildingPanel building={selected} state={selectedState} site={state}
            onClose={close} />}
        </div>
        <CampusTimeline count={count} slot={slot} time={state.time} outage={state.outage} outages={outages}
          playing={isPlaying} playDisabled={reduced} onChange={(s) => { setPlaying(false); setSlot(s) }}
          onTogglePlay={togglePlay} />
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
