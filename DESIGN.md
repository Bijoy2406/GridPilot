---
name: Gridpilot AI
description: A navy instrument panel lit by solar amber, shared by the pitch home page and the operator dashboard.
colors:
  navy: "#0B2545"
  blue: "#2F6FDB"
  link: "#2A64C8"
  amber: "#F5A623"
  amber-ink: "#B7791F"
  teal: "#14A38B"
  orange: "#C2410C"
  page: "#F4F7FB"
  surface: "#FFFFFF"
  surface-subtle: "#F8FAFC"
  surface-tint: "#EEF3F9"
  text-secondary: "#3B4A63"
  muted: "#5F6F86"
  outage-shade: "#94A3B8"
  success: "#087A69"
  success-strong: "#066B5C"
  danger: "#B91C1C"
  warning-bg: "#FFF8EB"
  unsafe-bg: "#FFF3EB"
  night-page: "#07111F"
  night-surface: "#0E1B2E"
  night-surface-subtle: "#13233A"
  night-text: "#E6EDF7"
  night-text-secondary: "#A9B8CC"
  night-muted: "#91A2B9"
  night-blue: "#5B8DEF"
  night-teal: "#2DBFA5"
  night-orange: "#E2622B"
  night-danger: "#F87171"
  night-success: "#34D399"
  night-brand: "#081A33"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 4vw + 0.5rem, 5.25rem)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Plus Jakarta Sans, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2rem, 3.6vw + 0.5rem, 3.6rem)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Plus Jakarta Sans, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.15rem"
    fontWeight: 700
    letterSpacing: "-0.02em"
  metric:
    fontFamily: "Plus Jakarta Sans, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.7rem, 2.3vw, 2.3rem)"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.03em"
    fontFeature: "tnum"
  body:
    fontFamily: "Plus Jakarta Sans, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Plus Jakarta Sans, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 600
    letterSpacing: "0.06em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.8rem"
    fontWeight: 600
    letterSpacing: "0.12em"
rounded:
  sm: "10px"
  md: "14px"
  lg: "20px"
  pill: "999px"
spacing:
  gutter: "clamp(16px, 5vw, 72px)"
  nav-height: "68px"
  control-height: "42px"
  card-padding: "clamp(1.25rem, 2vw, 2rem)"
  panel-padding: "1.15rem 1.3rem"
  grid-gap: "1rem"
components:
  button-primary:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.navy}"
    rounded: "{rounded.pill}"
    padding: "0 1.5rem"
    height: "52px"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    rounded: "{rounded.pill}"
    padding: "0 1.5rem"
    height: "52px"
  nav-pill:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    rounded: "{rounded.pill}"
    padding: "0 1rem"
    height: "{spacing.control-height}"
  tab-selected:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.surface}"
    rounded: "{rounded.pill}"
    padding: "0.52rem 1.15rem"
  tab-rail:
    backgroundColor: "{colors.surface-tint}"
    rounded: "{rounded.pill}"
    padding: "0.3rem"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "{spacing.card-padding}"
  kpi-tile:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    typography: "{typography.metric}"
    rounded: "{rounded.lg}"
    padding: "1.1rem 1.2rem 1rem"
  kpi-tile-featured:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.surface}"
    typography: "{typography.metric}"
    rounded: "{rounded.lg}"
  select:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.navy}"
    rounded: "{rounded.sm}"
    padding: "0.62rem 0.9rem"
    height: "44px"
  status-badge:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.mono}"
    rounded: "{rounded.pill}"
    padding: "0.25rem 0.75rem"
  warning:
    backgroundColor: "{colors.warning-bg}"
    textColor: "{colors.navy}"
    rounded: "{rounded.md}"
    padding: "0.9rem 1.1rem"
---

# Design System: Gridpilot AI

## Overview

**Creative North Star: "The Control Room at Dawn"**

Gridpilot looks like a calm control room just as the sun comes up: a deep navy instrument panel on a pale, cool page, with solar amber as the one warm signal. Amber marks the main action, the active step and the sun's own energy; everything else is navy ink, cool greys and four fixed power-source colours. The mood is precise and restrained. Hairline borders, tabular figures and full-pill controls carry the brand; colour appears when it means something.

The system serves two surfaces with one identity. The **home page** is a six-slide pitch (hero with the live 3D campus, problem, solution, proof, business, close) built to be understood in three minutes; it allows larger type, a navy closing slide and a few showcase effects. The **dashboard** is an operator workspace: a sticky sidebar of views, a bento grid of the plan, KPI tiles, charts and an outage timeline. Both read the same tokens from `App.css :root`, share the top bar and logo lockup, and switch theme together.

Motion is part of the language, not ornament: light travels along the energy-flow lines, the campus playback slows down at an outage or a source switch, and the selected tab pill slides. Every animation has a reduced-motion path.

**Key Characteristics:**
- Navy ink (`navy`) on a cool pale page (`page`); a near-black navy night theme.
- Solar amber as the single warm accent: primary action, current step, solar energy.
- Four fixed power-source colours shared by charts, the 3D campus, legends and diagrams: solar amber, battery teal, grid blue, generator orange.
- One sans family (Plus Jakarta Sans) in several weights, with tabular figures for every number; JetBrains Mono for times and small technical labels.
- Full pills for controls, 14–20px corners for surfaces, hairline navy-alpha borders.
- Flat surfaces at rest with whisper shadows; lift is reserved for focus, the headline KPI and the planner node.

### Design Principles

**The One Calm System Rule.** Home and dashboard share one visual identity (tokens, top bar, logo lockup, pill controls, power-source colours, theme switch) while keeping their purposes apart: storytelling and persuasion on the home page, operational decision-making on the dashboard. A new screen on either surface must look like it belongs to the other.

**The Cause-and-Effect Motion Rule.** Motion explains cause and effect, never decoration. Animation must communicate a meaningful interaction, an energy flow, a power status, a transition or operational feedback. If an animation would mean nothing with the sound off and the labels hidden, it does not ship.

## Colors

A restrained palette: navy and cool neutrals carry the screen, amber is the warm accent, and four semantic power colours appear only where energy is shown.

### Primary
- **Control-Room Navy** (`navy`): the ink for headings and body text in light mode, the brand header and chat chrome, the filled headline KPI tile and the closing slide of the home page. In the night theme it stays as the brand ground (`night-brand`) and logo ink.
- **Signal Blue** (`blue`, night `night-blue`): selected tabs and segmented controls, focus rings, hover borders, the slider accent and the grid-import power source. Links use `link` (#2A64C8) in light mode and `night-blue` in dark mode.

### Secondary
- **Solar Amber** (`amber`): the single warm accent. The primary home button (navy text on amber), the current home-section dot, the historical-replay dot, the hero underline highlight, peak-tariff chart bands, and the solar power source.

### Tertiary
- **Battery Teal** (`teal`, night `night-teal`): battery discharge and state of charge, "good" deltas and the chat's online state. The semantic `success-strong` token is the text colour for good change chips and the safe verdict.
- **Generator Orange** (`orange`, night `night-orange`): the diesel generator and outage emphasis on the campus.

### Neutral
- **Dawn Page** (`page`) and **Night Page** (`night-page`): the page grounds.
- **Surface** (`surface`, night `night-surface`), **Subtle Surface** (`surface-subtle`, night `night-surface-subtle`) and **Tint** (`surface-tint`): cards, inputs and tab rails, in rising tint.
- **Slate Secondary** (`text-secondary`, night `night-text-secondary`): supporting copy.
- **Muted Slate** (`muted`, night `night-muted`): labels, axis ticks and footnotes. Light muted text measures 4.76:1 on the page and 5.12:1 on white.
- **Outage Grey** (`outage-shade`): the shaded band where the grid is out, on every schedule chart.
- Hairlines are navy alpha, not grey: 9% for dividers and card borders, 16% for stronger edges (night: 14% and 24% of a pale blue-grey).
- **Caution Cream** (`warning-bg`) and **Unsafe Blush** (`unsafe-bg`): the plan-warning and NOT SAFE TO EXECUTE callouts.
- In both themes, `danger` is the red for **NOT SAFE TO EXECUTE** and worse deltas.

### Theme behaviour
The theme is a `data-theme="dark"` attribute on the root, toggled from the top bar and shared by every surface. Dark mode re-points the same token names: the page becomes `night-page`, surfaces become navy-blacks, text becomes `night-text`, and blue, teal and orange step up in lightness to keep contrast. Amber does not change. Shadows switch from navy alpha to black alpha. A theme switch cross-fades colours over 200ms, unless reduced motion is set. The 3D campus and the dot-grid backdrop read the theme and swap their own palettes.

### Named Rules
**The One Warm Signal Rule.** Amber is the only warm accent. It marks the main action, the current step and solar energy, and nothing else.

**The Fixed Source Colours Rule.** Solar is always amber, battery always teal, grid always blue, generator always orange: in charts, the 3D scene, legends, the energy-flow diagram and sparklines. These four are never reused for unrelated meaning.

**The Amber-Is-Not-Text Rule.** On light surfaces amber is a fill or a stroke, with an exception for the logo wordmark. Amber buttons carry navy text (about 7.6:1). **Amber Ink** (`amber-ink`) is for icons and large text only (3.4:1 on the page).

## Typography

**Display Font:** Plus Jakarta Sans (with Inter, then the system sans)
**Body Font:** Plus Jakarta Sans
**Label/Mono Font:** JetBrains Mono (with the system monospace)

**Character:** One geometric-humanist sans in four weights does all the talking, tightened at display sizes; the mono appears only for times, status badges and small technical labels, like the stamped text on an instrument.

### Hierarchy
- **Display** (700, `clamp(2.6rem, 4vw + 0.5rem, 5.25rem)`, 1.04, −0.04em): the home hero headline only, set line by line.
- **Headline** (700, `clamp(2rem, 3.6vw + 0.5rem, 3.6rem)`, 1.06, −0.03em, balanced wrap): home section titles; the close slide goes up to 5rem.
- **Title** (700, 1.15rem, −0.02em): dashboard panel headings (`h2`); `h1` is `clamp(1.4rem, 2vw, 1.75rem)`; card titles on the home page run 1.15–1.4rem.
- **Metric** (700, `clamp(1.7rem, 2.3vw, 2.3rem)`, 1.1, −0.03em, tabular figures): KPI values; home proof figures go up to 4.6rem at −0.04em.
- **Body** (400, 1rem, 1.6): copy and lists; home lead text is 1.05–1.4rem at 1.5, capped near 46rem.
- **Label** (600–650, 0.74–0.78rem, +0.05–0.08em, uppercase): KPI and table column labels.
- **Mono** (600, 0.8rem, +0.12em, uppercase): the home section kicker; 0.72–0.8rem for status badges and times.

### Named Rules
**The Tabular Numbers Rule.** Every figure that can change (costs, kWh, kg CO₂, percentages, times) uses tabular figures, so numbers align and do not jitter as they update.

**The One Family Rule.** Hierarchy comes from size, weight and tracking within Plus Jakarta Sans, not from a second display face. (Playfair Display is still requested in `index.html` but no style uses it.)

## Layout

- **Shell:** a sticky, translucent top bar (68px; 60px on short projector screens; 56px on phones) over a horizontal gutter of `clamp(16px, 5vw, 72px)` (16px on phones). The home page fixes the bar over its hero.
- **Home:** six full-viewport slides, content capped at 1240px, a section-dot rail on the right. Grids of three or four cards collapse to two at ≤1024px and one at ≤640px. The page scrolls freely on every screen.
- **Dashboard:** below 1100px the views are a pill row above the content. From 1100px the views and the planning-day selector sit in a sticky 15.5rem sidebar beside the content. The plan is a CSS grid of named areas. On small screens the outage timeline leads, then the cost-vs-carbon slider directly above the energy chart, in one column. From 1100px a 3fr/2fr grid puts the energy chart on the left with the slider and then the outage timeline beside it, so the KPI tiles and the chart stay in view while the slider moves; the battery chart pairs with the same-day comparison below. KPI tiles run four across, two below 900px, one below 360px. Below 1100px the plan explainer is a bottom dock ("Ask about your plan") with matching page padding, so it never covers content; from 1100px it is a 52px round button centred in the right gutter.
- **Campus view:** stage plus a 19rem side column (legend, building list), stacking at ≤860px.
- **Breakpoints in use:** 360, 520, 640, 900, 1024, 1100px wide, plus a short-screen query (`min-width: 641px and max-height: 820px`) tuned for 1366×768 projectors.
- **Rhythm:** card padding `clamp(1.25rem, 2vw, 2rem)` on the home page and 1.15–1.3rem on dashboard panels; grid gaps of 1rem (dashboard) and `clamp(1rem, 1.6vw, 1.5rem)` (home). Body copy is capped between 34rem and 52rem.
- **Touch targets:** controls are at least 40–44px tall; the top-bar controls share one height (42px, 40px on phones).

## Elevation & Depth

Surfaces are flat at rest. Cards sit on a whisper shadow (navy at 4–5% alpha) and a hairline border, so they barely lift off the page. Real lift is reserved for state and for the few things that must lead the eye: the filled headline KPI tile, the planner node in the energy-flow diagram (an amber halo), the primary home button (a soft amber glow) and focus. Depth behind content comes from a fixed dot-grid backdrop (blue-to-teal dots, about 40% opacity) and, in the hero, the 3D campus itself.

### Shadow Vocabulary
- **Hairline** (`0 1px 2px rgba(11,37,69,0.04)`): inputs and selects.
- **Resting** (`0 1px 3px rgba(11,37,69,0.04), 0 4px 12px -2px rgba(11,37,69,0.05)`): cards, KPI tiles, the sidebar rail.
- **Raised** (`0 2px 4px -1px rgba(11,37,69,0.04), 0 10px 28px -6px rgba(11,37,69,0.07)`): standalone panels and the campus building panel.
- **Amber glow** (`0 10px 28px -10px` amber at 80%): the primary home button only.
- **Planner halo** (`0 0 0 4px` amber at 12%): the planner node in the energy-flow diagram.
- In the night theme the same steps use black at 18–30% alpha.

### Named Rules
**The Flat-By-Default Rule.** A surface does not lift to look important. Lift answers a state (hover, focus, open) or marks the one thing on the screen that leads.

## Shapes

Controls are full pills (`pill`): top-bar buttons, tabs and their sliding indicator, home buttons, status badges, change chips. Surfaces round generously: `lg` (20px) for cards, panels, KPI tiles and the sidebar rail, `md` (14px) for inner tiles, flow nodes, the campus and icon wells, `sm` (10px) for selects and small chips. Borders are 1px hairlines of navy alpha. Dashed hairlines separate a card's footnote ("fact" row, source line) from its body. Icons are Lucide line icons at 1.6–1.8 stroke.

## Components

### Buttons
Precise and restrained: one amber action, everything else quiet.
- **Shape:** full pill, 52px tall on the home page.
- **Primary:** amber fill, navy text, weight 700, an amber glow; hover lifts 1px and deepens the glow.
- **Ghost:** translucent surface with a strong hairline; hover turns the border blue. On the navy close slide it becomes white text on 6% white.
- **Dashboard actions:** solid blue fill with white text, 44px minimum height.
- **Focus:** a 3px blue outline offset 3px (amber on navy grounds).

### Top bar and navigation
- A sticky bar, 90% page colour with a 14px blur and a hairline bottom border, shared by home and dashboard. On the left the logo lockup ("Gridpilot" in navy, "AI" in amber); on the right, pill controls of one height plus the round theme toggle.
- **Pills:** interactive pills use a surface fill and a strong hairline. Hover tints the fill and turns the border blue. A pressed pill fills blue. The historical replay pill uses a transparent background, a strong hairline and an amber dot.
- **Home section dots:** a translucent pill rail of 9px dots; the current one stretches to 22px and turns amber; a label slides in on hover or focus. Hidden on phones.

### Tabs and segmented controls
- A tinted pill rail with transparent pill buttons; the selected option is a blue pill with white text.
- When the layout can be measured, one indicator pill slides between options (220ms). Without it, the selected button keeps its own fill.
- In the dashboard sidebar the rail turns vertical and left-aligned, with 14px corners and an icon per view; icons drop below 520px.

### Cards and panels
- **Home cards:** white, 20px corners, hairline border, resting shadow, a 52px tinted icon well in the source or brand tone, and a dashed-rule "fact" row at the foot with an uppercase label and a big tabular value.
- **Dashboard panels:** the same white, 20px, hairline and resting shadow, with 1.15–1.3rem padding. Every plan panel uses this one look. A stale plan dims its cards to 45% opacity.
- **Never nest a card in a card**; inner groupings use dividers or tints.

### KPI tiles
- An uppercase label, then a tabular metric value, then a change chip for safe plans with a settled comparison, followed by a note or a sparkline. Change chips use the improvement colour and a written "Improvement:" or "Worse:" for screen readers. For an unsafe plan, the cost and CO₂ tiles show a neutral comparison note and the outage tile identifies the planned supply as unverified.
- For a safe plan, the **featured cost tile** leads with a navy-to-blue gradient, white text, an amber-tinted border and light-on-dark chips. All four tiles use the flat treatment for an unsafe plan.
- **Change chips:** standard tiles use a teal tint for better, blush for worse and a neutral tint for no change. Better or worse is decided by the metric, not by the sign.

### Inputs and fields
- **Select:** subtle surface, strong hairline, 10px corners, 44px tall, hairline shadow; hover and focus turn the border blue, with a 2px blue focus outline.
- **Range slider (cost vs CO₂ weight):** native range with blue accent, 44px tall.

### Status, warnings and honesty
- The **plan verdict** sits above the KPI tiles in 1.1rem body sans. A shield accompanies the verdict. A safe verdict names the outage window and planned sources or confirms the grid stays up. Safe uses `success-strong` and unsafe uses `danger`. Solver status, saved-plan status and solved weight appear below in small muted text when applicable.
- A **warning callout** has a cream ground, amber border, navy text and 12–14px corners. The unsafe variant uses a blush ground and a red heading with an alert shield in both themes. It names the failed check using the planner response. **Ask why** opens the main plan's explainer with a question ready to send.
- **Honesty strip:** small, muted text and pills stating that data is simulated. It appears near the campus, the backtest and the home close slide, and is never removed.

### Data visualisation
- Recharts schedule charts use stacked step areas (fill 65%) in the fixed source colours, plus a dashed navy demand line (6/3 dash). In dark mode the demand line becomes pale ink.
- **Bands:** outage periods are shaded `outage-shade` at 30%; peak-tariff periods are shaded amber at 18%.
- **Battery chart:** a teal state-of-charge line (2.5px) with dashed muted Min and Max reference lines labelled in words.
- **Axes:** horizontal grid lines only, in hairline colour; muted 10px ticks; no axis lines; time ticks every 3 hours (6 on phones).
- **Tooltips:** describe the whole 15-minute slot.
- Series and bands are always named in a legend or label; colour is never the only cue. Chart entry animation is 300ms and turns off under reduced motion. Sparklines are 34px, generator orange with a 16% area fill.
- Unsafe charts use a red-bordered diagnostic label and fade only the plotted series, keeping headings, descriptions, legends and ticks at full contrast. The same-day table uses a subdued surface with readable historical figures and a reference-only note.

### Outage timeline
A vertical list of times (mono, tabular) and events, each with a 0.65rem dot in a soft halo joined by a hairline rail. Grid events use blue dots, hollow when the grid is down and filled when it returns. Battery events use teal and generator events use orange.

### Energy-flow diagram (home, solution slide)
Four source pills (solar, battery, grid, generator) on the left, outlined in their source colour, connect by SVG lines to an amber-haloed planner node and then to the factory. A short light pulse travels each line; the sources take turns 0.8s apart, and the line to the factory never rests. Under reduced motion the lines stay still and fully drawn. On phones the sources become a row of four above the planner.

### 3D campus (signature)
- An "architect's model" of the site rendered in three.js: cream towers, soft greens and pale paving on a plinth in light mode; a muted night-blue model in dark mode. The scene background matches the page token exactly.
- Buildings take on the colour of the source that powers them. An unpowered building goes grey. Raised light-trail arcs run from the grid, battery and generator yards to the buildings they feed, one batch per source.
- **Sky:** it follows the real sun and moon times for Dhaka and the weather for that day: dawn and dusk gradients, overcast greys, cloud cover, and particle rain on a 2D canvas in front and behind.
- **Playback:** "Play the day" spends 250ms on a quiet 15-minute slot and 1.2s on a key moment (grid outage, or a grid, battery or generator switching), at 0.5×, 1× or 2×. The stage gets an orange outline and an "outage" chip while the grid is down.
- **Supply readout:** a live readout of what each source supplies sits over the bottom of the stage, below it on narrow screens. A side column holds a two-column legend and a building list that syncs with hover and selection. A building panel opens with a 180ms rise.
- **Performance and fallback:** a low-quality tier gives shorter arcs and about 30fps. A static fallback image replaces the scene without WebGL. Under reduced motion there is no auto-play, rain draws a single still frame, and transitions are instant.
- **Home hero:** on the home page the campus fills the right of the hero behind a page-coloured gradient, with a caption and play controls in the bottom-right.

### Motion components
- **Home reveal:** section content fades in and rises 18px once its heading enters the viewport past the observer’s 10% bottom inset (0.7s, `cubic-bezier(0.2, 0.7, 0.2, 1)`), with list items 80ms apart. The hero headline shows the energy picture through its letters using `/hero-mask-{light,dark}.svg` sized to 130% and `background-clip: text`. After the first-visit splash, its words rise through a CSS mask line by line (about 0.7s per word, 70ms apart). Section titles come into focus once per visit, word by word, from an 8px blur and a small rise (550ms per word, 90ms apart). The solution rail fills left to right over 1.6s as the steps fade in one by one. With reduced motion, everything appears at once and the picture fill stays.
- **React Bits effects** adapted in `web/src/fx` include StarBorder on the hero button, Threads behind the close slide, DotField as the page backdrop, and CountUp for animated figures (the exact value is always rendered). The title blur and hero mask use CSS alone. The dashboard uses only DotField, CountUp and the sliding indicator.
- The theme toggle swaps sun and moon with a rotate, and the chat launcher morphs to a close icon. Skeletons shimmer while the first plan loads. During recalculation the shown plan keeps its layout, the neutral verdict reads **Checking the new plan…**, and a live region announces the change. The inline indicator stays still under reduced motion.

## Do's and Don'ts

### Do:
- **Do** take every colour, radius and shadow from the `App.css :root` tokens, so both themes and both surfaces follow automatically.
- **Do** use the four fixed source colours for energy, and only for energy.
- **Do** keep amber to one warm signal per view: the main action, the current step or solar.
- **Do** use tabular figures for every changing number, and show units next to values.
- **Do** label simulated data as simulated wherever it appears.
- **Do** give every animation a `prefers-reduced-motion: reduce` path (no movement, or an instant change) and keep content visible without it.
- **Do** make sure every animation shows a cause and effect: energy moving, power changing, a state transition or feedback.
- **Do** keep focus visible: a 2–3px blue outline (amber on navy), offset 2–4px.
- **Do** keep controls at least 40–44px tall, and check layouts at 1366×768, tablet and phone in both themes.
- **Do** pair colour with words, icons or patterns in charts, badges and deltas (WCAG 2.2 AA; screen-reader text for KPI changes).

### Don't:
- **Don't** set amber body text on a light surface (about 2:1). Use navy text on amber buttons.
- **Don't** add a second accent colour or reuse a source colour for an unrelated meaning.
- **Don't** add a second display typeface; hierarchy comes from Plus Jakarta Sans weights and sizes.
- **Don't** lift surfaces for emphasis; one featured tile per view leads, everything else stays flat.
- **Don't** nest cards, or use side-stripe accent borders or gradient text.
- **Don't** add decorative motion on the dashboard (looping glows, drifting shapes); showcase effects stay on the home page.
- **Don't** ship generic AI/shadcn dashboards, neon sci-fi HUDs, stock-photo utility imagery or playful consumer styling (from PRODUCT.md).
