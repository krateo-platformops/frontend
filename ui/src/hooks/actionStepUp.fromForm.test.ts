/**
 * Where a verification trip says "from a form": the same decision that makes an action not reopenable (a Form's values are not kept), handed on so
 * the blocked-window dialog and the way back can say so. A control that reopens by itself says nothing of it.
 */
import { describe, expect, it, vi } from 'vitest'

import type { GateDecision } from '../stepup/stepUpGate'
import type { WidgetAction } from '../types/Widget'

import { fromFormFlag, fromFormOf, reopenableOf, stepUpBeforeSend } from './actionStepUp'
import type { ActionContext, ActionRuntime } from './useHandleActions'

const widget = { kind: 'Button', metadata: { name: 'b', namespace: 'ns' } } as ActionRuntime['widget']
const runtime = (over: Partial<ActionRuntime> = {}): ActionRuntime => ({ resourcesRefs: { items: [] }, widget, ...over })
const action = { id: 'go', type: 'rest' } as unknown as WidgetAction

describe('fromFormOf', () => {
  it('is true for what a Form passes (a failure or refusal handler, an interaction, secret fields) and false for a button or a row', () => {
    expect(fromFormOf(runtime())).toBe(false)
    expect(fromFormOf(runtime({ onFailed: () => true }))).toBe(true)
    expect(fromFormOf(runtime({ onRefused: () => true }))).toBe(true)
    expect(fromFormOf(runtime({ secretPaths: [['password']] as unknown as ActionRuntime['secretPaths'] }))).toBe(true)
  })

  it('agrees with reopenableOf: a Form action is the one that does not reopen, and a plain button does', async () => {
    expect(await reopenableOf(action, runtime())).not.toBeNull()
    expect(await reopenableOf(action, runtime({ onFailed: () => true }))).toBeNull()
  })
})

describe('fromFormFlag', () => {
  it('is the flag for a Form and nothing at all for anything else', () => {
    expect(fromFormFlag(runtime({ onFailed: () => true }))).toEqual({ fromForm: true })
    expect(fromFormFlag(runtime())).toEqual({})
  })
})

describe('the trip after the dialog', () => {
  const needed: GateDecision = { acr: 'gold', kind: 'needed' }
  const ctxWith = (require: ReturnType<typeof vi.fn<(requirement: object) => Promise<void>>>) => ({
    setLoading: vi.fn(),
    stepUp: { decide: vi.fn(), recheck: () => needed, require },
  }) as unknown as ActionContext

  it('hands "from a form" to the gate, and not for a button', async () => {
    const require = vi.fn<(requirement: object) => Promise<void>>(() => Promise.resolve())
    await stepUpBeforeSend(ctxWith(require), needed, action, runtime({ onFailed: () => true }))
    expect(require).toHaveBeenLastCalledWith(expect.objectContaining({ action: null, fromForm: true }))
    await stepUpBeforeSend(ctxWith(require), needed, action, runtime())
    expect(require.mock.lastCall?.[0]).not.toHaveProperty('fromForm')
  })
})
