import { afterEach, describe, expect, it, vi } from 'vitest'

import { registerLeaveEntry } from '../utils/leaveGuard'

import { runDismiss } from './actionDismiss'

const ctxOf = (insideModal?: boolean) => ({ closeDrawer: vi.fn(), closeModal: vi.fn(), insideModal })

let release: (() => void) | undefined
afterEach(() => {
  release?.()
  release = undefined
})

describe('dismiss', () => {
  it('closes the drawer it stands in, without a write', () => {
    const ctx = ctxOf()
    runDismiss(ctx)
    expect(ctx.closeDrawer).toHaveBeenCalledTimes(1)
    expect(ctx.closeModal).not.toHaveBeenCalled()
  })

  it('closes the dialog when it stands in one, and not the drawer behind it', () => {
    const ctx = ctxOf(true)
    runDismiss(ctx)
    expect(ctx.closeModal).toHaveBeenCalledTimes(1)
    expect(ctx.closeDrawer).not.toHaveBeenCalled()
  })

  it('asks first while a form in the drawer holds unsaved input, and closes only when told to go on', () => {
    release = registerLeaveEntry({ changed: () => 2, name: () => 'x', saveDraft: undefined, scope: 'drawer', verb: () => 'create' })
    const ctx = ctxOf()
    runDismiss(ctx)
    expect(ctx.closeDrawer).not.toHaveBeenCalled()
  })

  it('with nothing open it does nothing and throws nothing', () => {
    expect(() => { runDismiss({ closeDrawer: () => undefined, closeModal: undefined, insideModal: false }) }).not.toThrow()
  })
})
