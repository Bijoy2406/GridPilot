import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Calendar, Check, ChevronDown, Search, X, Zap } from 'lucide-react'
import type { ApiResult, DayInfo } from '../api/client'
import { SelectSkeleton } from './Skeleton'

const shortDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function formatShortDate(iso: string) {
  const parsed = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) ? iso : shortDateFormat.format(parsed)
}

type DayFilter = 'all' | 'outage' | 'demo'

/** The planning day: a custom, searchable dropdown in the sidebar that every view follows. */
export default function DaySelector({ days, selectedDate, onChange }: { days: ApiResult<DayInfo[]> | null; selectedDate: string; onChange: (date: string) => void }) {
  const id = useId()
  const labelId = `${id}-label`
  const listId = `${id}-listbox`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<DayFilter>('all')
  const [activeIndex, setActiveIndex] = useState(0)
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({})
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])

  const allDays = useMemo(() => (days?.ok ? days.data : []), [days])
  const selected = useMemo(() => allDays.find((day) => day.date === selectedDate), [allDays, selectedDate])
  const hasOutages = useMemo(() => allDays.some((day) => day.outage), [allDays])
  const hasDemo = useMemo(() => allDays.some((day) => day.demo), [allDays])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allDays.filter((day) => {
      if (filter === 'outage' && !day.outage) return false
      if (filter === 'demo' && !day.demo) return false
      if (!q) return true
      const nice = formatShortDate(day.date).toLowerCase()
      return day.date.toLowerCase().includes(q)
        || day.label.toLowerCase().includes(q)
        || day.weekday.toLowerCase().includes(q)
        || nice.includes(q)
    })
  }, [allDays, query, filter])

  const safeActiveIndex = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : -1

  function openMenu() {
    setQuery('')
    setFilter('all')
    const idx = Math.max(0, allDays.findIndex((day) => day.date === selectedDate))
    setActiveIndex(idx)
    setOpen(true)
  }

  function closeMenu(restoreFocus = false) {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  function pick(date: string) {
    onChange(date)
    closeMenu(true)
  }

  // Position the floating popover right below (or beside/above) the trigger button.
  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.min(Math.max(rect.width, 300), window.innerWidth - 24)
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))
      const spaceBelow = window.innerHeight - rect.bottom - 16
      const openUp = spaceBelow < 240 && rect.top > spaceBelow
      setMenuStyle(openUp
        ? { position: 'fixed', left, bottom: window.innerHeight - rect.top + 6, width, maxHeight: Math.min(380, rect.top - 24) }
        : { position: 'fixed', left, top: rect.bottom + 6, width, maxHeight: Math.min(380, Math.max(200, spaceBelow)) })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  // Focus search box (when many days) or selected option on open, and close on outside click.
  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => {
      if (allDays.length > 6 && searchRef.current) searchRef.current.focus()
      else optionRefs.current[Math.max(0, activeIndex)]?.focus()
      optionRefs.current[Math.max(0, activeIndex)]?.scrollIntoView?.({ block: 'nearest' })
    })
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      closeMenu(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open, allDays.length]) // eslint-disable-line react-hooks/exhaustive-deps

  function onListKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeMenu(true)
      return
    }
    if (filtered.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      const next = (safeActiveIndex + 1) % filtered.length
      setActiveIndex(next)
      optionRefs.current[next]?.scrollIntoView?.({ block: 'nearest' })
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      const next = (safeActiveIndex - 1 + filtered.length) % filtered.length
      setActiveIndex(next)
      optionRefs.current[next]?.scrollIntoView?.({ block: 'nearest' })
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
      optionRefs.current[0]?.scrollIntoView?.({ block: 'nearest' })
    } else if (event.key === 'End') {
      event.preventDefault()
      const last = filtered.length - 1
      setActiveIndex(last)
      optionRefs.current[last]?.scrollIntoView?.({ block: 'nearest' })
    } else if (event.key === 'Enter' && safeActiveIndex >= 0) {
      event.preventDefault()
      pick(filtered[safeActiveIndex].date)
    }
  }

  return <section className="day-selector" aria-label="Day selection">
    {!days && <div className="day-field"><p role="status" className="skeleton-status">Loading days…</p><SelectSkeleton /></div>}
    {days && !days.ok && days.error.kind !== 'aborted' && <p className="warning" role="alert">{days.error.message}</p>}
    {days?.ok && (days.data.length > 0 ? (
      <div className="day-field">
        <span id={labelId} className="day-picker-label">Planning day</span>
        <button
          ref={triggerRef}
          type="button"
          id="planning-day"
          className={`day-picker-trigger${open ? ' is-open' : ''}`}
          role="combobox"
          data-value={selectedDate}
          aria-labelledby={labelId}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listId}
          title={selected ? `${selected.date} — ${selected.label}` : undefined}
          onClick={() => (open ? closeMenu(false) : openMenu())}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              if (!open) openMenu()
            }
          }}
        >
          <span className="day-picker-icon" aria-hidden="true"><Calendar size={16} /></span>
          <span className="day-picker-value">
            <span className="day-picker-date">
              {selected ? formatShortDate(selected.date) : 'Select a day'}
              {selected?.weekday && <span className="day-picker-weekday">{selected.weekday}</span>}
            </span>
            <span className="day-picker-sub">{selected ? selected.label : 'Pick a planning day'}</span>
          </span>
          <ChevronDown className="day-picker-chevron" size={16} aria-hidden="true" />
        </button>
        {selected && (selected.demo || selected.outage || selected.holiday) && (
          <div className="day-picker-badges">
            {selected.demo && <span className="day-badge day-badge--demo">Demo day</span>}
            {selected.outage && <span className="day-badge day-badge--outage"><Zap size={11} aria-hidden="true" />Outage</span>}
            {selected.holiday && <span className="day-badge day-badge--holiday">Holiday</span>}
          </div>
        )}
        {open && createPortal(
          <div ref={menuRef} className="day-picker-popover" style={menuStyle} onKeyDown={onListKeyDown}>
            {allDays.length > 6 && (
              <div className="day-picker-search">
                <Search size={14} className="day-picker-search-icon" aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  placeholder="Search date or label…"
                  aria-label="Filter planning days"
                  onChange={(event) => { setQuery(event.target.value); setActiveIndex(0) }}
                />
                {query && (
                  <button type="button" className="day-picker-clear" aria-label="Clear search" onClick={() => { setQuery(''); setActiveIndex(0); searchRef.current?.focus() }}>
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {(hasOutages || hasDemo) && allDays.length > 4 && (
              <div className="day-picker-filters" role="group" aria-label="Filter days">
                <button type="button" aria-pressed={filter === 'all'} onClick={() => { setFilter('all'); setActiveIndex(0) }}>All ({allDays.length})</button>
                {hasOutages && <button type="button" aria-pressed={filter === 'outage'} onClick={() => { setFilter('outage'); setActiveIndex(0) }}>Outage</button>}
                {hasDemo && <button type="button" aria-pressed={filter === 'demo'} onClick={() => { setFilter('demo'); setActiveIndex(0) }}>Demo</button>}
              </div>
            )}
            <div id={listId} className="day-picker-list" role="listbox" aria-labelledby={labelId}>
              {filtered.length === 0 ? (
                <p className="day-picker-empty">No matching days found.</p>
              ) : filtered.map((day, index) => {
                const isSelected = day.date === selectedDate
                const isActive = index === safeActiveIndex
                return (
                  <button
                    key={day.date}
                    ref={(el) => { optionRefs.current[index] = el }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`day-picker-option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => pick(day.date)}
                  >
                    <span className="day-picker-option-main">
                      <span className="day-picker-option-top">
                        <span className="day-picker-option-date">{formatShortDate(day.date)}</span>
                        <span className="day-picker-option-iso">{day.date} · {day.weekday}</span>
                      </span>
                      <span className="day-picker-option-label">{day.label}</span>
                      {(day.demo || day.outage || day.holiday) && (
                        <span className="day-picker-option-tags">
                          {day.demo && <span className="day-badge day-badge--demo">Demo</span>}
                          {day.outage && <span className="day-badge day-badge--outage">Outage</span>}
                          {day.holiday && <span className="day-badge day-badge--holiday">Holiday</span>}
                        </span>
                      )}
                    </span>
                    {isSelected && <Check className="day-picker-check" size={16} aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </div>,
          document.body,
        )}
      </div>
    ) : <p>No planning days available.</p>)}
  </section>
}
