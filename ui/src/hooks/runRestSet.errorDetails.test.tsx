// @vitest-environment jsdom
/**
 * A write-set op's own words for its failure can carry `errorDetails`: the toast keeps the op's sentence and the
 * help sits first behind "Details". Without it the toast is the sentence alone, exactly as before.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { isValidElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'

const makeCtx = (): RunRestSetContext => ({
  apiBaseUrl: 'http://sp',
  confirm: vi.fn(() => Promise.resolve(true)),
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn() } as unknown as RunRestSetContext['message'],
  notification: { error: vi.fn(), success: vi.fn() } as unknown as RunRestSetContext['notification'],
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  resolveJq: vi.fn((expression: string) => Promise.resolve(expression)),
  setLoading: vi.fn(),
  supportsCallProvenance: () => Promise.resolve(false),
})

const refused = (): Response => ({ ok: false, status: 403, text: () => Promise.resolve(JSON.stringify({ message: 'forbidden: cannot patch deployments', reason: 'Forbidden' })) } as unknown as Response)

const op = (onError: WriteOp['onError']): WriteOp[] => [{ onError, path: '/apis/apps/v1/namespaces/demo/deployments/web', payload: { spec: { replicas: 2 } }, verb: 'PATCH' }]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const shownDescription = (ctx: RunRestSetContext): unknown => {
  const [[shown]] = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls as [[{ description: unknown }]]
  return shown.description
}

describe('runRestSet — an op\'s errorDetails', () => {
  it('shows the op\'s sentence, with the help first behind Details, then the status and the server\'s text', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(refused())))
    const ctx = makeCtx()

    await runRestSet(op({ errorDetails: 'Copy the fix and apply it yourself, or ask someone who can.', errorMessage: 'web was not changed.' }), ctx)

    const description = shownDescription(ctx)
    expect(isValidElement(description)).toBe(true)
    render(<>{description as never}</>)
    expect(screen.getByTestId('plain-refusal').querySelector('p')!.textContent).toBe('web was not changed.')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    const text = screen.getByTestId('plain-refusal').textContent ?? ''
    expect(screen.getByTestId('plain-refusal-help').textContent).toBe('Copy the fix and apply it yourself, or ask someone who can.')
    expect(text.indexOf('Copy the fix')).toBeLessThan(text.indexOf('403 - Forbidden'))
    expect(text).toContain('cannot patch deployments')
  })

  it.each([undefined, '', '  '])('without errorDetails, or with a blank one (%j), the description is the sentence alone, as before', async (errorDetails) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(refused())))
    const ctx = makeCtx()

    await runRestSet(op({ errorDetails, errorMessage: 'web was not changed.' }), ctx)

    expect(shownDescription(ctx)).toBe('web was not changed.')
  })

  it('help alone, with no sentence of the op\'s own: the set\'s own failure sentence stays, and the help sits first behind Details', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(refused())))
    const ctx = makeCtx()

    await runRestSet(op({ errorDetails: 'Ask someone who can.' }), ctx)

    const description = shownDescription(ctx)
    expect(isValidElement(description)).toBe(true)
    render(<>{description as never}</>)
    expect(screen.getByTestId('plain-refusal').querySelector('p')!.textContent).toContain('Step 1 of 1')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(screen.getByTestId('plain-refusal-help').textContent).toBe('Ask someone who can.')
  })

  it('no help and no words of its own: the set\'s sentence alone, as before', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(refused())))
    const ctx = makeCtx()

    await runRestSet(op({ errorDetails: '  ' }), ctx)

    expect(typeof shownDescription(ctx)).toBe('string')
  })
})
