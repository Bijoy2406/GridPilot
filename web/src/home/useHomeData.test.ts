import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import type { ApiResult, PlanResponse } from '../api/client'
import { backtestFixture } from '../test/backtestFixture'
import { days, planFixture } from '../test/fixtures'
import { useHomeData } from './useHomeData'

const ok = <T,>(data: T): ApiResult<T> => ({ ok: true, data })

beforeEach(() => {
  vi.spyOn(api, 'days').mockResolvedValue(ok(days))
  vi.spyOn(api, 'plan').mockResolvedValue(ok(planFixture()))
  vi.spyOn(api, 'backtest').mockResolvedValue(ok(backtestFixture()) as never)
})
afterEach(() => vi.restoreAllMocks())

it('loads day, plan and backtest once', async () => {
  const { result } = renderHook(() => useHomeData())
  expect(result.current.status).toBe('loading')
  await waitFor(() => expect(result.current.status).toBe('ready'))
  expect(api.days).toHaveBeenCalledTimes(1)
  expect(api.plan).toHaveBeenCalledTimes(1)
  expect(api.backtest).toHaveBeenCalledTimes(1)
  expect(vi.mocked(api.plan).mock.calls[0][0]).toEqual({ date: '2024-07-02', w: 0.5 })
  expect(result.current.plan).not.toBeNull()
  expect(result.current.facts?.dayLabel).toBe('Demo day: monsoon')
  expect(result.current.error).toBeNull()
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
