// @vitest-environment jsdom
/**
 * WHAT A REFUSED ACTION SAYS, chosen by the HTTP status, the answer's machine-readable reason and the verb sent; never by the
 * wording of the server's message. The server's text stays behind "Details".
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { isValidElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { failureText } from '../widgets/Form/submitFailure'

import answersMeasured from './__fixtures__/refusalAnswers.json'
import { restAction } from './__fixtures__/restAction'
import { httpFailure } from './actionFailure'
import { refusalSentence, refusalToast } from './refusalToast'
import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'
import { type ActionContext, dispatchAction } from './useHandleActions'

const NOT_FOUND = 'This wasn’t found. It may already be deleted. Reload the page.'
const TAKEN = 'That name is already taken. Choose another.'
const CHANGED = 'Somebody changed this in the meantime. Reload and try again.'
const NOT_ACCEPTED = 'The cluster didn’t accept this request, so nothing was changed. Its answer is under Details.'
const NOT_ACCEPTED_STEP = 'The cluster didn’t accept this request. Its answer is under Details.'
const NOT_ACCEPTED_TITLED = 'Nothing was changed. The cluster’s answer is under Details.'
const NOT_ACCEPTED_SERVICE = 'The service didn’t accept this request.'
const GENERIC = 'That did not go through. Try again, and ask an administrator if it keeps happening.'
const FORBIDDEN = 'You do not have permission to do this. Ask an administrator for access.'

const status = (code: number, reason?: string, message = 'server text') => ({ apiVersion: 'v1', code, kind: 'Status', message, status: 'Failure', ...(reason ? { reason } : {}) })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the sentence of a refusal', () => {
  it.each(['DELETE', 'PUT', 'PATCH'])('404 on a %s: not found, for a delete and a change alike', (verb) => {
    expect(refusalSentence(404, { verb }, status(404, 'NotFound'))).toBe(NOT_FOUND)
  })

  it('404 on a create, or with no verb known, is not about this object: the general sentence', () => {
    expect(refusalSentence(404, { verb: 'POST' }, status(404, 'NotFound'))).toBe(GENERIC)
    expect(refusalSentence(404)).toBe(GENERIC)
  })

  it('name taken: only a create answered AlreadyExists', () => {
    expect(refusalSentence(409, { verb: 'POST' }, status(409, 'AlreadyExists'))).toBe(TAKEN)
    expect(refusalSentence(409, { verb: 'POST' }, status(409, 'Conflict'))).toBe(CHANGED)
    expect(refusalSentence(409, { verb: 'PATCH' }, status(409, 'AlreadyExists'))).toBe(CHANGED)
    expect(refusalSentence(409, { verb: 'PUT' }, status(409, 'Conflict'))).toBe(CHANGED)
    expect(refusalSentence(409, { verb: 'DELETE' }, status(409, 'Conflict'))).toBe(CHANGED)
  })

  it('the wording of the message decides nothing', () => {
    expect(refusalSentence(409, { verb: 'POST' }, status(409, 'Conflict', 'x already exists'))).toBe(CHANGED)
    expect(refusalSentence(500, { verb: 'POST' }, status(500, 'InternalError', 'admission webhook "a" denied the request'))).toBe(GENERIC)
  })

  it('a Status answering 400, or 422 with no field named: the cluster did not accept it', () => {
    expect(refusalSentence(400, { resource: 'deployments', verb: 'POST' }, status(400, 'BadRequest'))).toBe(NOT_ACCEPTED)
    expect(refusalSentence(400, {}, status(400))).toBe(NOT_ACCEPTED)
    expect(refusalSentence(422, { verb: 'POST' }, status(422, 'Invalid'))).toBe(NOT_ACCEPTED)
    expect(refusalSentence(422, { verb: 'POST' }, { ...status(422, 'Invalid'), details: { causes: [{ field: 'metadata.name', message: 'bad', reason: 'FieldValueInvalid' }] } })).toBe(GENERIC)
  })

  it('403 is permission, and what is not a Status is not called refused as sent', () => {
    expect(refusalSentence(403, {}, status(403, 'Forbidden'))).toBe(FORBIDDEN)
    expect(refusalSentence(403, {}, status(403))).toBe(FORBIDDEN)
    // a proxy's page is no Status: no `kind`
    expect(refusalSentence(400, {}, { code: 400 })).toBe(GENERIC)
    expect(refusalSentence(400, {}, {})).toBe(GENERIC)
  })

  it('the action’s own words win, and the server’s text stays behind Details', () => {
    const toast = refusalToast(404, status(404, 'NotFound'), (text) => text, 'The key was not revoked.', { description: 'The key was not revoked.', message: '' }, { verb: 'DELETE' })
    render(<>{toast.description}</>)
    expect(screen.getByTestId('plain-refusal').querySelector('p')!.textContent).toBe('The key was not revoked.')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(screen.getByTestId('plain-refusal').textContent).toContain('server text')
  })
})

const answers = (...list: [number, unknown][]) => {
  let next = 0
  vi.stubGlobal('fetch', vi.fn(() => {
    const [code, body] = list[Math.min(next, list.length - 1)]
    next += 1
    return Promise.resolve({ ok: code < 300, status: code, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)
  }))
}

const shownSentence = (description: ReactNode): string => {
  if (!isValidElement(description)) { return typeof description === 'string' ? description : '' }
  render(<>{description}</>)

  return screen.getByTestId('plain-refusal').querySelector('p')!.textContent ?? ''
}

const described = (ctx: { notification: unknown }): ReactNode =>
  ((ctx.notification as { error: ReturnType<typeof vi.fn> }).error.mock.calls[0][0] as { description: ReactNode }).description

describe('a button’s delete that finds nothing', () => {
  it('says not found, and is not reported as done', async () => {
    answers([404, status(404, 'NotFound')])
    const ctx = {
      apiBaseUrl: 'http://sp',
      closeDrawer: vi.fn(),
      confirm: vi.fn(() => Promise.resolve(true)),
      eventsBaseUrl: 'http://ev',
      getAccessToken: vi.fn(() => 'tok'),
      invalidateQueries: vi.fn(() => Promise.resolve()),
      message: { destroy: vi.fn(), loading: vi.fn() },
      navigate: vi.fn(),
      notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
      openDrawer: vi.fn(),
      openModal: vi.fn(),
      provenanceEnabled: false,
      registerCleanup: vi.fn(),
      reloadRoutes: vi.fn(),
      resolveJq: vi.fn((expr: string) => Promise.resolve(expr)),
      setLoading: vi.fn(),
      subscribeSse: vi.fn(() => () => undefined),
      supportsCallProvenance: () => Promise.resolve(false),
    } as unknown as ActionContext
    await dispatchAction(restAction(), { resourcesRefs: { items: [{ allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'DELETE' as const }] } }, ctx)
    expect(shownSentence(described(ctx))).toBe(NOT_FOUND)
    expect((ctx.notification as unknown as { success: ReturnType<typeof vi.fn> }).success).not.toHaveBeenCalled()
  })
})

const setCtx = (): RunRestSetContext => ({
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
const step = (verb: WriteOp['verb'], name: string): WriteOp => ({ path: `/apis/apps/v1/namespaces/demo/deployments/${name}`, payload: {}, verb })

describe('a step of a list', () => {
  it('a name taken: the step, the plain sentence and what stayed; the server’s text behind Details', async () => {
    answers([201, {}], [409, status(409, 'AlreadyExists', 'deployments.apps "b" already exists')])
    const ctx = setCtx()
    await runRestSet([step('PATCH', 'a'), step('POST', 'b')], ctx)
    const sentence = shownSentence(described(ctx))
    expect(sentence).toContain('Step 2 of 2')
    expect(sentence).toContain(TAKEN)
    expect(sentence).toContain('The step before it was already done and stays.')
    expect(sentence).not.toContain('already exists')
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))
    expect(screen.getByTestId('plain-refusal').textContent).toContain('deployments.apps "b" already exists')
  })

  it('a delete that finds nothing stops the list, unless the step says that is fine', async () => {
    answers([404, status(404, 'NotFound')], [200, {}])
    const ctx = setCtx()
    const results = await runRestSet([step('DELETE', 'a'), step('DELETE', 'b')], ctx)
    expect(results).toHaveLength(1)
    expect(shownSentence(described(ctx))).toContain(NOT_FOUND)

    answers([404, status(404, 'NotFound')], [200, {}])
    const fine = setCtx()
    expect(await runRestSet([{ ...step('DELETE', 'a'), okStatuses: [404] }, step('DELETE', 'b')], fine)).toHaveLength(2)
    expect(fine.notification.error).not.toHaveBeenCalled()
  })

  it('not accepted after a step was done: what stays is said by the set, never that nothing was changed', async () => {
    answers([201, {}], [400, status(400, 'BadRequest')])
    const ctx = setCtx()
    await runRestSet([step('PATCH', 'a'), step('POST', 'b')], ctx)
    const sentence = shownSentence(described(ctx))
    expect(sentence).toContain(NOT_ACCEPTED_STEP)
    expect(sentence).toContain('The step before it was already done and stays.')
    expect(sentence).not.toContain('nothing was changed')
    expect(sentence).not.toContain('Try again')
  })

  it('a refusal for lack of permission reads as it did', async () => {
    answers([403, status(403, 'Forbidden', 'cannot patch deployments')])
    const ctx = setCtx()
    await runRestSet([step('PATCH', 'a'), step('PATCH', 'b')], ctx)
    expect(shownSentence(described(ctx))).toContain('failed: cannot patch deployments.')
  })
})

describe('a form the cluster did not accept', () => {
  it.each([400, 422])('%i: the sentence, under Details, and nothing to try again', (code) => {
    const text = failureText(httpFailure(code, status(code, 'BadRequest'), (value) => value))
    expect(text.advice).toBe(NOT_ACCEPTED_TITLED)
    expect(text.title).toBe('The cluster didn’t accept this')
    expect(text.detailsLabel).toContain('Details')
    expect(text.retry).toBe(false)
    expect(text.raw).toBe('server text')
  })

  it('an RBAC 403 keeps its words', () => {
    expect(failureText(httpFailure(403, status(403, 'Forbidden'), (value) => value)).title).toBe('You can’t do this here')
  })
})

/** The word "Details" is said only where something sits under it. */
describe('a sentence that points at Details has Details', () => {
  const opened = (): string => {
    fireEvent.click(screen.getByRole('button', { name: /Details/ }))

    return screen.getByTestId('plain-refusal').querySelector('pre')!.textContent ?? ''
  }

  it.each([['with the server’s text', 'server text'], ['with none', '']])('a toast, %s', (_what, message) => {
    const toast = refusalToast(400, status(400, 'BadRequest', message), (text) => text, undefined, { description: '', message: '' }, { verb: 'POST' })
    render(<>{toast.description}</>)
    expect(screen.getByTestId('plain-refusal').querySelector('p')!.textContent).toBe(NOT_ACCEPTED)
    expect(opened()).toContain('400')
  })

  it('a step of a list, with no help of its own and no text from the server', async () => {
    answers([400, status(400, 'BadRequest', '')])
    const ctx = setCtx()
    await runRestSet([step('PATCH', 'a'), step('PATCH', 'b')], ctx)
    expect(shownSentence(described(ctx))).toContain(NOT_ACCEPTED_STEP)
    expect(opened()).toContain('400')
  })

  it('a form, with no text from the server: the reason is under it', () => {
    const text = failureText(httpFailure(400, status(400, 'BadRequest', ''), (value) => value))
    expect(text.raw).not.toBe('')
    expect(text.detailsLabel).toContain('Details')
  })

  it('a service shows none of its words, so its sentence does not point at Details, in a form either', () => {
    const answer = status(400, 'BadRequest', 'the service’s own words')
    const failure = httpFailure(400, { kind: answer.kind }, (value) => value, NOT_ACCEPTED_SERVICE)
    const text = failureText(failure.kind === 'http' ? { ...failure, saysWhenToRetry: true } : failure)
    expect(text.advice).toBe(NOT_ACCEPTED_SERVICE)
    expect(text.title).toBe('Not done')
    expect(text.raw).not.toContain('own words')
    expect(text.retry).toBe(false)
  })
})

/** Answers measured through snowplow's /call: RBAC, the apiserver, snowplow, admission policies, webhooks and Kyverno. */
describe('each measured answer', () => {
  const forbidden = (verb: string) => `You do not have permission to ${verb} configmaps in refusals. Ask an administrator for access.`
  const EXPECTED = [
    forbidden('create'), forbidden('delete'), forbidden('change'),
    NOT_FOUND, TAKEN, CHANGED,
    NOT_ACCEPTED, NOT_ACCEPTED, GENERIC, NOT_ACCEPTED, NOT_ACCEPTED,
    NOT_ACCEPTED, NOT_ACCEPTED, forbidden('create'),
    NOT_ACCEPTED, NOT_ACCEPTED, forbidden('create'), forbidden('create'), NOT_ACCEPTED, NOT_ACCEPTED, NOT_ACCEPTED, NOT_ACCEPTED,
    null, NOT_ACCEPTED,
  ]

  it('has an expectation for each', () => {
    expect(EXPECTED).toHaveLength(answersMeasured.length)
  })

  it.each(answersMeasured.map((row, at) => [row.source, row.case, row, EXPECTED[at]] as const))('%s: %s', (_source, _case, row, sentence) => {
    if (sentence === null) {
      expect(row.http).toBeLessThan(300)
      return
    }
    expect(refusalSentence(row.http, { namespace: 'refusals', resource: 'configmaps', verb: row.verb }, row.body)).toBe(sentence)
  })
})
