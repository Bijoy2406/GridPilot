import { lazy, Suspense } from 'react'
import { SceneBoundary } from '../campus/webgl'
import { useDecoration } from '../hooks/useDecoration'
import { useDocumentTheme } from '../hooks/useDocumentTheme'
import './dot-backdrop.css'

const DotField = lazy(() => import('../fx/DotField'))

const THEME = {
  dark: { gradientFrom: '#7FA8F5', gradientTo: '#5ED6BF', baseOpacity: 0.18, opacity: 0.7 },
  light: { gradientFrom: '#8CB4F2', gradientTo: '#6FD1BF', baseOpacity: 0.14, opacity: 0.62 },
}

/**
 * A dot grid with a soft lens that follows the cursor. It draws only while the cursor moves, so
 * it costs nothing at rest. No focus-in intro, which leaves the dots blurred
 * while a slow machine loads the page. Decorative; holding the mouse button does not zoom, so clicks behave as usual.
 */
export default function DotBackdrop({ place }: { place: 'dashboard' | 'home' | 'hero' }) {
  const theme = useDocumentTheme()
  if (!useDecoration()) return null

  return <div className={`dot-backdrop dot-backdrop--${place}`} aria-hidden="true">
    <SceneBoundary fallback={null}>
      <Suspense fallback={null}>
        <DotField {...THEME[theme]} dotRadius={1.3} dotSpacing={18} glowColor="#F5A623" interactive holdToZoom={false}
          intro={false} maxDevicePixelRatio={1} lightMode={theme === 'light'} />
      </Suspense>
    </SceneBoundary>
  </div>
}
