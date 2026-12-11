# Dashboard design freeze

Status: **FROZEN** — approved as the baseline for the next development phase (homepage, then one whole-product audit, then release candidate).

Baseline: branch `dashboard-redesign` working tree after the fourth supervised Codex pass (real unsafe-plan demo). Verified at freeze: frontend tests, TypeScript, ESLint and production build pass; safe and unsafe states checked in light and dark; slider layout shift 0px; all approved High findings addressed.

## Stopping policy

1. No further dashboard redesign or implementation pass.
2. No automatic Impeccable dashboard critiques.
3. Medium and Low findings below stay deferred unless they materially affect usability, safety, accessibility or functionality.
4. No chasing a critique score.
5. No cosmetic changes just because another design alternative exists.
6. Preserve the current implementation and all existing user changes.

## When dashboard work may resume

- A genuine Critical or High issue is discovered.
- A regression breaks existing functionality.
- A security, operational-safety or data-integrity issue is discovered.
- A serious accessibility defect stops users completing an important task.

## Deferred findings (from Impeccable critique 2, 25/40)

Medium

- **F8** Charts add ~16 unnamed Tab stops; no "view as table" alternative.
- **F9** Mixed cost-weight wording: Campus header "weight 0.50", explainer "w = 0.50", Trade-off "w 0.05 - 1".
- **F10** Slider effect not spelled out (no "vs previous setting" line); energy chart y-axis rescales between settings.
- **F11** Below 1100px the outage timeline sits between the KPIs and the slider.
- **F12** Several day pickers (Trade-off repeats the sidebar; Campus "Change day"; Backtest shows an inert picker).
- **F13** Day dropdown truncates the day's key fact.
- **F14** Backtest "How this was measured" open by default with config strings and commands.
- **F15** Backtest is 403px wide on a 390px phone (weight control `width: max-content`).
- **F18** Header says "Dhaka commercial microgrid" while the campus lists real university buildings; label as an illustrative model.
- **F19** Campus on phone: With/Without switch wraps, 3D stage starts below the first screen.
- Trade-off copy "Every weight gives the same plan on this day" contradicts the two dots shown and the slider note.

Low

- **F16** Backtest forecast metrics in mono, tiles nested in a card.
- **F17** Battery teal reused for explainer suggestion chips; double focus ring on the composer.
- **F20** Mixed formats: "2 Jul 2024" vs "2024-07-02"; "CO2" vs "CO₂".
- **F21** "Plan for…" header spacing; "See the trade-off curve" isolated between cards.
- **F22** Phone view tabs are small (11.8px).
- 11.84px legend item, 10.56px Backtest kicker, an overshoot (bounce) easing curve of unknown source.
- Battery chart ticks 850 and 950 crowd each other.
- On an unsafe plan "NOT SAFE TO EXECUTE" appears three times (banner, verdict line, chart label).
- One override-banner line shows the planner's raw wording `generator_kw=0 kW`.
- Backtest `savingWords` prints "4.7 % lower" with a stray space.
- Accepted exception, not a defect: the amber "AI" in the logo wordmark (1.9:1 on light).

## Deferred findings (from the code review of the uncommitted dashboard work)

- **R1** `src/energy_brain/api/routers/explain.py`: an `/explain` call with overrides is counted against the question limit before the override plan is computed. If the what-if limit is full, the user gets 429 and still loses one question. Fix: compute the override plan before `service.limiter.hit(client)`.
- **R2** `web/src/components/ExplainerPanel.tsx` (Retry condition): Retry is hidden when `message.request.overrides !== overrides` (identity check). After closing and reopening the chat, Retry disappears for an override question even though it resends that message's own saved request. Fix: delete the identity check.
- **R3** `web/src/components/safetyText.ts:5`: the banner regex copies the field order of `risk.reasons.format_reason` by hand. If the backend format changes, the banner silently falls back to raw `RISK FAIL: check=…` text. Fix: one backend test pinning the field order.
