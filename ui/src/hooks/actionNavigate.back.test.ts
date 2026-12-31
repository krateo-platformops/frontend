// @vitest-environment jsdom
/** `navigate.back`: to where the person came from inside the app; `path` when there is no such page. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { WidgetAction } from '../types/Widget'

import { runNavigate } from './actionNavigate'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const run = async (idx: number | undefined, extra: Record<string, unknown> = {}, confirmed = true) => {
  window.history.replaceState(idx === undefined ? null : { idx }, '')
  const ctx = { confirm: vi.fn(() => Promise.resolve(confirmed)), goBack: vi.fn(), message: { destroy: vi.fn() }, navigate: vi.fn(), notification: { error: vi.fn() } }
  const action = { back: true, id: 'back', path: '/compositions', type: 'navigate', ...extra } as unknown as WidgetAction & { type: 'navigate' }
  await runNavigate(action, {} as unknown as ActionRuntime, ctx as unknown as ActionContext)

  return { back: ctx.goBack.mock.calls.length, to: ctx.navigate.mock.calls.map(([path]) => path as string) }
}

afterEach(() => { window.history.replaceState(null, '') })

describe('navigate.back', () => {
  it('goes one step back when the person came from a page of the app', async () => {
    expect(await run(2)).toEqual({ back: 1, to: [] })
  })

  it('goes to `path` when the page was opened directly', async () => {
    expect(await run(0)).toEqual({ back: 0, to: ['/compositions'] })
    expect(await run(undefined)).toEqual({ back: 0, to: ['/compositions'] })
  })

  it('without `back` it always goes to `path`', async () => {
    expect(await run(2, { back: false })).toEqual({ back: 0, to: ['/compositions'] })
  })

  it('asks first when it is told to, and stays when the answer is no', async () => {
    expect(await run(2, { requireConfirmation: true }, false)).toEqual({ back: 0, to: [] })
  })
})
