/* eslint-disable no-template-curly-in-string -- a navigate path is a `${field}` template */
/**
 * `navigate.pathValueKey`: the destination is the whole value of one field of the row the action was fired from
 * (an external change-request URL). Only an http(s) URL or an in-app route is followed.
 */
import { describe, expect, it, vi } from 'vitest'

import type { WidgetAction } from '../types/Widget'

import { runNavigate } from './actionNavigate'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const ctxOf = (confirm = true) => {
  const ctx = {
    confirm: vi.fn(() => Promise.resolve(confirm)),
    message: { destroy: vi.fn() },
    navigate: vi.fn(),
    notification: { error: vi.fn() },
    resolveJq: vi.fn(),
    setLoading: vi.fn(),
  }
  return { ctx, typed: ctx as unknown as ActionContext }
}
const action = (extra: Record<string, unknown> = {}) => ({ id: 'open-cr', pathValueKey: 'changeUrl', type: 'navigate', ...extra }) as unknown as WidgetAction & { type: 'navigate' }
const runtimeOf = (row: Record<string, unknown> | undefined) => ({ customPayload: row }) as unknown as ActionRuntime

describe('navigate pathValueKey', () => {
  it('goes to the row\'s whole value, an external URL as it is, and reads no expression', async () => {
    const { ctx, typed } = ctxOf()
    await runNavigate(action(), runtimeOf({ changeUrl: 'https://git.example.com/org/repo/pull/7?a=1&b=2' }), typed)
    expect(ctx.navigate).toHaveBeenCalledExactlyOnceWith('https://git.example.com/org/repo/pull/7?a=1&b=2')
    expect(ctx.resolveJq).not.toHaveBeenCalled()
  })

  it('two rows go to their own value', async () => {
    const { ctx, typed } = ctxOf()
    await runNavigate(action(), runtimeOf({ changeUrl: 'https://x.example/1' }), typed)
    await runNavigate(action(), runtimeOf({ changeUrl: '/compositions/a/b' }), typed)
    expect(ctx.navigate.mock.calls.map((call) => call[0] as string)).toEqual(['https://x.example/1', '/compositions/a/b'])
  })

  // eslint-disable-next-line no-script-url -- the value under test: the data must not be able to send a person to a script
  it.each(['javascript:alert(1)', 'data:text/html,<b>x</b>', '//evil.example/x', 'ftp://x/y', 'vbscript:x', 'mailto:a@b.c'])('%s is refused with one sentence and goes nowhere', async (value) => {
    const { ctx, typed } = ctxOf()
    await runNavigate(action(), runtimeOf({ changeUrl: value }), typed)
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledOnce()
  })

  it('a missing, empty or non-text value, or no row at all, goes nowhere', async () => {
    const { ctx, typed } = ctxOf()
    await runNavigate(action(), runtimeOf({}), typed)
    await runNavigate(action(), runtimeOf({ changeUrl: '  ' }), typed)
    await runNavigate(action(), runtimeOf({ changeUrl: 42 }), typed)
    await runNavigate(action(), runtimeOf(undefined), typed)
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(4)
  })

  it('wins over `path`, and waits for the confirmation when it asks for one', async () => {
    const declined = ctxOf(false)
    await runNavigate(action({ path: '/ignored', requireConfirmation: true }), runtimeOf({ changeUrl: 'https://x.example/1' }), declined.typed)
    expect(declined.ctx.navigate).not.toHaveBeenCalled()
    const accepted = ctxOf(true)
    await runNavigate(action({ path: '/ignored', requireConfirmation: true }), runtimeOf({ changeUrl: 'https://x.example/1' }), accepted.typed)
    expect(accepted.ctx.navigate).toHaveBeenCalledExactlyOnceWith('https://x.example/1')
  })

  it('without it, `path` works as it did', async () => {
    const { ctx, typed } = ctxOf()
    await runNavigate(action({ path: '/compositions/${ns}', pathValueKey: undefined }), runtimeOf({ ns: 'a' }), typed)
    expect(ctx.navigate).toHaveBeenCalledExactlyOnceWith('/compositions/a')
  })
})
