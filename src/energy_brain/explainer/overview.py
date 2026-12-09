"""A short, vetted description of Gridpilot AI for general questions about the system itself.

The Explainer is locked to tool output so that it cannot invent facts. Questions such as "how does it work?"
are not about one day's numbers, so they get their own tool, ``get_system_overview``, that returns this text.
It is written from the product spec (``Gridpilot AI - PRD.md``) and the README; keep it in step with them. It
must stay honest: the optimiser decides, the AI only explains, and every figure shown here is simulated.
"""

from __future__ import annotations

OVERVIEW_NOTE = (
    "General description of Gridpilot AI, not data about today's plan. For this plan's numbers, use "
    "the other tools."
)

OVERVIEW: tuple[tuple[str, str], ...] = (
    (
        "what_it_is",
        "Gridpilot AI plans a commercial site's energy for the next day. It decides when to use "
        "solar power, when to charge or use the battery, when to buy from the grid, when to run "
        "flexible loads such as air conditioning and EV charging, and when the diesel generator is "
        "needed. Its goals are a lower electricity bill, lower CO2, and the lights staying on "
        "during grid outages.",
    ),
    (
        "problem",
        "Many commercial and industrial sites in Bangladesh pay high prices at peak hours, lose "
        "power during load-shedding and burn diesel in backup generators. Even with rooftop solar "
        "and a battery, they usually run them on fixed rules, such as charge when the sun is up or "
        "start the generator when the grid drops. Fixed rules ignore tomorrow's sun, the price "
        "windows and the carbon in grid power, so money and emissions are wasted.",
    ),
    (
        "how_it_works",
        "Several agents each do one job. The Forecast agent predicts solar output and site demand "
        "for every 15-minute slot, with a low, expected and high range. The Signal agent supplies "
        "the tariff windows, the grid CO2 factor, the diesel cost and the outage blocks. The Assets "
        "agent holds the limits of the battery, generator, grid, air conditioning and EV charging. "
        "The Planner is a mathematical optimiser that picks the cheapest or cleanest schedule that "
        "respects every limit. The Risk agent re-checks the plan against a pessimistic low-solar "
        "forecast and sends it back for re-planning if it fails. The Explainer answers why "
        "questions using only numbers from the other agents. The Evaluator replays past days to "
        "measure the savings against two simple rule-based baselines.",
    ),
    (
        "why_efficient",
        "The optimiser looks at the whole day at once instead of reacting hour by hour. It charges "
        "the battery when energy is cheap or solar is plentiful, uses solar and the battery during "
        "the costly peak hours, keeps enough charge to cover a grid outage, and starts the diesel "
        "generator only when nothing cheaper can keep the site running. One cost-versus-carbon "
        "slider lets the operator choose how much to favour a lower bill or lower emissions.",
    ),
    (
        "trust_and_safety",
        "A deterministic optimiser makes every decision; the AI language model only explains them, "
        "using numbers from the other agents, and it cannot change the plan. If a plan cannot meet "
        "every hard constraint it is shown as NOT SAFE TO EXECUTE. All data in this demonstration "
        "is simulated: synthetic load, simulated solar output and synthetic outages, in a "
        "historical replay.",
    ),
    (
        "who_for",
        "It is built for commercial and industrial sites that have rooftop solar, a battery or "
        "diesel backup: garment factories first, then hospitals, cold storage and commercial "
        "towers. It is sold as software per site, mainly through solar and battery installers, "
        "either as a monthly subscription or as a share of verified savings. Prices will be set "
        "after the first pilot.",
    ),
    (
        "dashboard",
        "The dashboard shows the day's plan with its cost, CO2, generator hours and outage window, "
        "the energy and battery charts, and a same-day comparison with simple rules. It also has a "
        "3D campus view of the site, the trade-off between cost and carbon, what-if tools for a "
        "cloud event and operator overrides, and backtest results for 2024.",
    ),
)
