import type { PlanResponse } from '../api/client'
import { baselines } from '../backtest/data'
import type { BacktestData } from '../backtest/data'
import { compareDailyCost, savingWords } from '../backtest/comparison'
import { formatBdt, formatKg } from '../formatting'
import { useSameDay } from './useSameDay'

export default function SameDayComparison({ plan, source, selectedDate, onSeeLimits, diagnostic = false }: { plan: PlanResponse; source: BacktestData; selectedDate: string; onSeeLimits: () => void; diagnostic?: boolean }) {
  const { current, result, day, explanation } = useSameDay(plan, source, selectedDate)
  return <section className={`same-day-card chart-section${diagnostic ? ' same-day-card--diagnostic' : ''}`} aria-label="Baseline vs Gridpilot AI, same day">
    <h3>Baseline vs Gridpilot AI, same day</h3>
    {diagnostic && <p className="muted">Shown for reference only. This plan is not safe to execute.</p>}
    <p className="muted">synthetic data, 2024 replay · {selectedDate}{current && ` · solved at ${Math.round(plan.weight * 100)}% cost weight`}</p>
    {explanation ? <p className="muted">{explanation} The backtest covers 2024 days at 0%, 50% and 100% cost weight.</p>
      : !result ? <p role="status">Loading same-day comparison…</p>
        : !result.ok ? <p className="muted">Same-day comparison unavailable. {result.error.kind !== 'aborted' && result.error.message}</p>
          : !day ? <p className="muted">Date outside the backtest returned by the API. The backtest covers 2024 days at 0%, 50% and 100% cost weight.</p>
            : !day.included ? <p className="muted">This day was excluded: {day.excluded_reason ?? 'No settlement available.'}</p>
              : <>
                <table className="comparison-table">
                  <caption>Adjusted backtest settlement for {day.date}</caption>
                  <thead><tr><th scope="col">Method</th><th scope="col">Settled cost (BDT)</th><th scope="col">Settled CO₂ (kg)</th></tr></thead>
                  <tbody>{(['optimiser', ...baselines] as const).map((key) => {
                    const method = day.methods[key]
                    const name = key === 'optimiser' ? 'Gridpilot AI' : result.data.baseline_names[key]
                    const saving = diagnostic || key === 'optimiser' ? null : compareDailyCost(method?.adjusted_cost_bdt ?? null, day.methods.optimiser?.adjusted_cost_bdt ?? null)
                    return <tr key={key}>
                      <th scope="row">{name}{saving && <span className="daily-saving">
                        Gridpilot AI {saving.difference >= 0 ? 'saves' : 'costs'} {formatBdt(Math.abs(saving.difference))} BDT{saving.difference < 0 && ' more'}
                        {' '}({saving.percent === null ? 'percentage unavailable: zero baseline cost' : savingWords(saving.percent, 'cost')})
                      </span>}</th>
                      <td>{method?.adjusted_cost_bdt == null ? 'Unavailable' : formatBdt(method.adjusted_cost_bdt)}</td>
                      <td>{method?.adjusted_co2_kg == null ? 'Unavailable' : formatKg(method.adjusted_co2_kg)}</td>
                    </tr>
                  })}</tbody>
                </table>
                <p className="muted">Adjusted figures price any battery end-of-day shortfall. These are historical settled values.</p>
              </>}
    <button type="button" className="limits-link" onClick={onSeeLimits}>See limits of these numbers</button>
  </section>
}
