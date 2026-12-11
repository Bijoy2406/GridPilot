# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences.

- **Operators**: energy or facility managers at Bangladeshi factories, hospitals, cold-storage sites and office towers. They plan the next day, often with load-shedding outages ahead, and need to trust a schedule enough to act on it.
- **Judges and buyers**: they see the product for about three minutes with no technical explanation. They must grasp the value and the business model, not the architecture.

## Product Purpose

Gridpilot AI plans a commercial site's solar, battery, HVAC, EV charging and diesel generator for the next 24 hours, to cut electricity cost and CO2. A deterministic optimiser makes every decision; an AI only explains it, using numbers from the other agents. Success: an operator sees why the plan is cheaper and safe through an outage, and a judge understands that in three minutes.

## Positioning

The optimiser decides and the AI only explains. A deterministic planner makes every decision and re-checks the plan against a pessimistic low-solar case; a plan that fails is flagged NOT SAFE TO EXECUTE. The AI can only explain, and every number it quotes is traced to the plan.

## Operating Context

- The plan is for the next day, in 15-minute slots, in local Dhaka time.
- Outages (load-shedding) are known in advance and shape the plan: battery charge is held for them and the generator is used last.
- Business model, as intended and not yet a priced offer: site-level software, typically sold through solar and battery installers, on a subscription or savings-share basis.
- The pitch has a hard 3-minute limit with no time to explain technical terms.

## Capabilities and Constraints

- Seven agents: Forecast, Signal, Assets, Planner, Risk, Explainer and Evaluator.
- The Explainer answers only from the plan's tool output, or from a short vetted description of the product, and every number it quotes is verified.
- Plans trade cost against CO2 with a weight.
- The backend is FastAPI and the frontend is React/Vite, with charts and a 3D campus view.

## Brand Commitments

- Name: Gridpilot AI.
- Voice: calm, plain-spoken, trustworthy, in plain business words with real numbers.
- Never presents simulated data as real.
- Anti-references (confirmed): generic AI/shadcn dashboards, neon crypto or sci-fi HUDs, stock-photo corporate utility sites, and playful consumer apps.

## Evidence on Hand

- A 2024 backtest against two rule-based baselines (solar-first and no-battery), from the app's own data.
- Simulated Dhaka site data: weather (NASA POWER, Open-Meteo), pvlib solar output, synthetic load, tariffs and an outage calendar. It must always be labelled simulated.
- No real customers, pilots, testimonials or prices exist yet. Future work must not invent any.

## Product Principles

1. Show the outage story; do not explain the technology.
2. Every number traces to the plan, and simulated data is always labelled as simulated.
3. The headline answer comes first (cost, CO2, outage safety); detail comes on demand.

## Accessibility & Inclusion

- WCAG 2.2 AA contrast in light and dark themes.
- Reduced motion respected: every animation has a calm alternative.
- Colour is never the only cue; charts and statuses also use words, icons or patterns.
- Fully usable by keyboard and screen reader, with text alternatives for charts.
