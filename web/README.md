# Gridpilot AI frontend

Vite + React + TypeScript dashboard for the FastAPI backend. The scaffold loads labelled planning days and
requests a plan at `w=0.5`, selecting `2024-07-02` when available. It shows the API's status, safe flag, warnings
and totals. Schedule charts (#28) and chat (#30) are placeholders. Recharts is pinned for later use.

## Run frontend and backend together

Requires Node.js 22.12+ (22 or a newer LTS release), npm 9.5+, and the Python environment described in the
[root README](../README.md#setup).

In a terminal at the repository root, activate that Python environment and run:

```bash
pip install -r requirements.txt
uvicorn energy_brain.api.app:app --reload --port 8000
```

The backend is at http://localhost:8000; its interactive API docs are at http://localhost:8000/docs.
Without processed data or trained models it uses the sample-data fallback and returns warnings.

In another terminal, from the repository root:

```bash
cd web
npm install
npm run gen:api
npm run dev
```

Open http://localhost:5173. Vite uses port 5173 and fails if it is occupied, keeping the backend's default CORS
origins consistent. Both `localhost:5173` and `127.0.0.1:5173` are allowed by the API.

With `VITE_API_BASE_URL` unset or empty, development uses `http://localhost:8000` and production builds use
the website's own origin (relative requests such as `/days`). To use another backend, set it before starting Vite:

```bash
VITE_API_BASE_URL=http://localhost:8000 npm run dev
```

For a persistent local setting, copy `.env.example` to `.env.local` and edit `VITE_API_BASE_URL`. Restart Vite
after changing it. For production, set the variable before `npm run build`; Vite embeds it at build time.
`VITE_*` variables are public browser configuration: never put secrets in them. A remote backend must allow
the frontend's origin through its `EB_CORS_ORIGINS` setting.

Run the frontend checks from `web/`:

```bash
npm run lint
npm run test -- --run
npm run build
```

`npm run test` starts Vitest in watch mode. Tests use React Testing Library and mocked `fetch`; they do not
require the backend. `npm run build` checks TypeScript and creates `dist/`. `npm run preview` serves that
production build locally. `node_modules/`, `dist/` and local environment files are ignored by Git.

## Home page and routes

`/` is a six-section pitch page for judges (problem, what Gridpilot AI does, proof, business model, live demo link),
written in plain language. `/dashboard` is the full dashboard (Today's plan, Campus 3D, trade-off, backtest,
limits, and the AI chat).

| Route | Shows |
| --- | --- |
| `/` | Home page |
| `/dashboard` | Dashboard |
| `/#campus`, `/#tradeoff`, `/#backtest`, `/#limits` | Old links; redirect to `/dashboard#…` |
| `/dashboard#ask` | Dashboard with the AI chat open ("Ask the AI why" on the home page) |

- **Presenter keys:** Arrow Right/Down, Page Down and Space go to the next section; Arrow Left/Up and Page Up go
  back; Home and End jump to the first and last. Keys are ignored while typing and with Ctrl, Cmd or Alt held.
  The dots on the right do the same.
- **Data sources:** every number on the home page comes from the backend through `src/home/homeFacts.ts`: the demo
  day's `/plan` (outage and peak windows, buildings powered, day cost, CO2 and generator hours) and the year
  replay's `/backtest` (cost and CO2 against each baseline), with the day picked from `/days`. Nothing is
  hard-coded. While loading each slot shows a skeleton; if the backend is down it says "Live data unavailable"
  and shows no number. If only `/backtest` fails, the day facts stay and the year table says unavailable.
- **Honest direction:** a worse result is shown as "higher", never rounded into a win.
- **Accessibility:** reduced motion turns off smooth scrolling and fade-ins; without WebGL the hero shows a still
  campus image. The 3D code stays a separate lazy chunk.

## Campus 3D view

The **Campus 3D** tab (`#campus`) shows a stylised 3D model of the Daffodil International University campus built
with React Three Fiber. Each building lights up by its power source (grid, solar, battery, generator) or goes dark
for the selected day's 15-minute plan. A timeline slider and "Play the day" step through the 96 slots; click a
building (or pick it from the list) for its status, load and source split. The header names the day and weight
the view uses; "Change day" opens the Today's plan tab, which has the day picker.

- **Grid-only vs plan toggle:** "Without Gridpilot AI (grid only)" turns every building dark during outage slots;
  "With Gridpilot AI plan" keeps them lit from the battery, generator and solar exactly as the plan supplies. The mode
  and selected building survive a plan reload.
- **Illustrative model, simulated data:** building footprints and floor counts are our own estimates traced from
  public imagery, and no Google imagery or DIU logo is shipped. Per-building data is derived from the site plan
  (`/plan` arrays): each building takes a fixed share of the site base load and HVAC, and all buildings share the
  site's supply mix. The energy data is the same simulated site as the rest of the dashboard.
- **Where the data lives:** `src/campus/campus.json` (footprints, heights, load shares, ground features) is
  validated by `campusData.ts`; `campusState.ts` turns a plan slot into per-building states.
- **Fallback and preferences:** without WebGL, or if the scene fails to start, the view shows the static
  `public/campus-fallback.webp` next to the building list. Reduced motion disables Play and auto-rotate; playback
  also pauses when the browser tab or the campus tab is hidden. The 3D code is a separate lazy chunk.
- **Dev preview:** with `npm run dev`, open `/campus-preview.html` (not part of the production build). Options:
  `?hero=1` (the landing-page hero), `?bare=1` (only the 3D scene at midday, full window; used to regenerate the
  fallback image), `?quality=low|high`, `?theme=dark`, `?loading=1`.
- **Known limitation:** a WebGL context lost while the page is open is not detected; the canvas freezes instead
  of switching to the fallback image.

## API contract and client

[The API guide](../docs/api.md) describes the backend. `npm run gen:api` reads `../docs/openapi.json` and writes
`src/api/generated.ts`. Include that generated file with frontend changes; regenerate it whenever the
contract changes. Do not edit the generated types by hand.

`src/api/client.ts` exposes `days`, `plan`, `backtest`, `backtestDays`, `explain` and `health`. Request bodies,
query parameters and response types come from the generated contract. Each call returns an `ApiResult<T>`:

```ts
import { api } from './src/api/client'

const result = await api.plan({ date: '2024-07-02', w: 0.5 })
if (result.ok) {
  console.log(result.data.safe)
} else {
  console.error(result.error.kind, result.error.message)
}
```

Errors distinguish FastAPI validation lists (`validation`, preserving field locations), structured backend
errors (`api`, preserving `code`, HTTP status and `retry_after_s`, including `/explain` HTTP 429), network
failures (`network`), unrecognised HTTP errors (`http`) and invalid JSON on successful responses (`response`).
The client does not automatically retry rate-limited requests. Network failures show the backend startup command
in development; production advises checking `/health`, waking a sleeping Space, and checking build-time API settings.

A successful HTTP response can contain an unsafe plan. Always check `safe` and show its `banners`,
`forecast_fallback` and `signal_fallback`. Unsafe plans are diagnostic only and must not be presented as
executable. Totals are displayed directly from the API without rounding or frontend accounting.

## Production with the API

Build with `npm ci && npm run build` and no `VITE_API_BASE_URL` override. From the repository root run:

```bash
EB_STATIC_DIR=web/dist EB_WARMUP=0 uvicorn energy_brain.api.app:app --port 8010
```

Open http://localhost:8010. This serves the built site and API together; `npm run preview` serves only the
frontend, so it needs an explicit separate API URL at build time and a matching backend CORS origin.
Local `.env.local` or `.env.production.local` settings can override the default when building locally.
The Docker context excludes these files and builds the site with relative requests.
For Hugging Face Spaces packaging and deployment, follow [docs/deploy.md](../docs/deploy.md).
