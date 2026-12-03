import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { resolveRoute } from './routing'
import { hideSplash } from './splash'

const HomePage = lazy(() => import('./home/HomePage'))

const route = resolveRoute(window.location.pathname, window.location.hash)
if (route.redirectTo) window.history.replaceState(null, '', `${route.redirectTo.split('#')[0]}${window.location.search}#${route.redirectTo.split('#')[1]}`)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {route.page === 'dashboard' ? <App /> : <Suspense fallback={null}><HomePage /></Suspense>}
  </StrictMode>,
)
hideSplash()
