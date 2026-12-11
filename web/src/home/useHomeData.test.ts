import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { ApiResult, PlanResponse } from '../api/client'
import { backtestDaysFixture, backtestFixture } from '../test/backtestFixture'
import { days, planFixture } from '../test/fixtures'
import { useHomeData } from './useHomeData'

const ok = <T,>(data: T): ApiResult<T> => ({ ok: true, data })

beforeEach(() => {
  vi.spyOn(api, 'days').mockResolvedValue(ok(days))
  vi.spyOn(api, 'plan').mockResolvedValue(ok(planFixture()))
  vi.spyOn(api, 'backtest').mockResolvedValue(ok(backtestFixture()) as never)
  vi.spyOn(api, 'backtestDays').mockResolvedValue(ok(backtestDaysFixture()))
})
afterEach(() => vi.restoreAllMocks())

it('loads the plan and maps the selected demo day to settled cost and CO₂ chips', async () => {
  const replay = backtestDaysFixture()
  replay.days[1].methods.optimiser!.adjusted_cost_bdt = 153158
  replay.days[1].methods.baseline_solar_first!.adjusted_cost_bdt = 169146
  replay.days[1].methods.optimiser!.adjusted_co2_kg = 22
  vi.mocked(api.backtestDays).mockResolvedValue(ok(replay))
  const { result } = renderHook(() => useHomeData())
  expect(result.current.status).toBe('loading')
  await waitFor(() => expect(result.current.status).toBe('ready'))
  expect(api.days).toHaveBeenCalledTimes(1)
  expect(api.plan).toHaveBeenCalledTimes(1)
  expect(api.backtest).toHaveBeenCalledTimes(1)
  expect(vi.mocked(api.backtestDays).mock.calls).toEqual([[{ weight: 0.5 }]])
  expect(vi.mocked(api.plan).mock.calls[0][0]).toEqual({ date: '2024-07-02', w: 0.5 })
  expect(result.current.plan).not.toBeNull()
  expect(result.current.facts?.dayLabel).toBe('Demo day, 2 Jul 2024')
  expect(result.current.facts?.dayDeltas).toMatchObject({
    cost: { text: '9.5% lower', tone: 'good', versus: 'vs solar-first / charge-on-arrival rule (settled)' },
    co2: { text: '10.0% higher', tone: 'bad' },
  })
  expect(result.current.error).toBeNull()
})

it('keeps the plan and year proof when the settled day request fails', async () => {
  vi.mocked(api.backtestDays).mockResolvedValue({ ok: false, error: { kind: 'network', message: 'down' } })
  const { result } = renderHook(() => useHomeData())
  await waitFor(() => expect(result.current.status).toBe('ready'))
  expect(api.backtestDays).toHaveBeenCalledTimes(1)
  expect(result.current.facts?.dayDeltas).toEqual({})
  expect(result.current.facts?.dayCostBdt).toBe('152,703')
  expect(result.current.facts?.yearCostVsBaseline).toHaveLength(2)
})

it('error when plan fails', async () => {
  vi.mocked(api.plan).mockResolvedValue({ ok: false, error: { kind: 'network', message: 'down' } })
  const { result } = renderHook(() => useHomeData())
  await waitFor(() => expect(result.current.status).toBe('error'))
  expect(result.current.error).toBe('down')
  expect(result.current.plan).toBeNull()
  expect(result.current.facts).toBeNull()
})

it('aborts on unmount', async () => {
  const signals: AbortSignal[] = []
  vi.mocked(api.days).mockImplementation((signal?: AbortSignal) => { signals.push(signal!); return new Promise(() => {}) })
  const { unmount } = renderHook(() => useHomeData())
  expect(signals[0].aborted).toBe(false)
  unmount()
  expect(signals[0].aborted).toBe(true)
})

it('aborts the plan request on unmount', async () => {
  const signals: AbortSignal[] = []
  vi.mocked(api.plan).mockImplementation((_b, signal?: AbortSignal) => { signals.push(signal!); return new Promise<ApiResult<PlanResponse>>(() => {}) })
  const { unmount } = renderHook(() => useHomeData())
  await waitFor(() => expect(signals).toHaveLength(1))
  unmount()
  expect(signals[0].aborted).toBe(true)
})
