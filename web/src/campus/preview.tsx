import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import CampusCanvas from './scene/CampusCanvas'

// Dev-only page (web/campus-preview.html) for looking at and screenshotting the 3D campus before it has a tab.
// URL options: ?theme=dark&quality=low&rotate=1

const params = new URLSearchParams(window.location.search)

export default function Preview() {
  const [theme, setTheme] = useState<'light' | 'dark'>(params.get('theme') === 'dark' ? 'dark' : 'light')
  const [quality, setQuality] = useState<'high' | 'low'>(params.get('quality') === 'low' ? 'low' : 'high')
  const [autoRotate, setAutoRotate] = useState(params.get('rotate') === '1')
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const ink = theme === 'dark' ? '#E6EDF7' : '#0B2545'
  const button = { font: '13px system-ui, sans-serif', padding: '6px 10px', borderRadius: 8, cursor: 'pointer',
    border: `1px solid ${ink}33`, background: theme === 'dark' ? '#0F1D30' : '#FFFFFF', color: ink }
  return <div style={{ position: 'fixed', inset: 0, background: theme === 'dark' ? '#07111F' : '#F4F7FB' }}>
    <CampusCanvas theme={theme} quality={quality} autoRotate={autoRotate} selectedId={selected} hoveredId={hovered}
      onSelect={setSelected} onHover={setHovered} />
    <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 8, flexWrap: 'wrap', color: ink,
      font: '13px system-ui, sans-serif', alignItems: 'center' }}>
      <button type="button" style={button} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        Theme: {theme}
      </button>
      <button type="button" style={button} onClick={() => setQuality(quality === 'high' ? 'low' : 'high')}>
        Quality: {quality}
      </button>
      <button type="button" style={button} onClick={() => setAutoRotate(!autoRotate)}>
        Rotate: {autoRotate ? 'on' : 'off'}
      </button>
      <span>hover: {hovered ?? '-'} · selected: {selected ?? '-'}</span>
    </div>
  </div>
}

createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>)
