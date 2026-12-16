/* eslint-disable no-template-curly-in-string -- override values carry ${…} jq expressions and the {now} token as text */
/**
 * `{now}` in a payloadToOverride value: the moment the action is fired, written at dispatch, so a second click
 * sends a new one. It needs no form; text without it, and `${…}` expressions, are as they were.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { buildPayload } from './buildPayload'

afterEach(() => { vi.useRealTimers() })

const resolveJq = vi.fn((expression: string) => Promise.resolve(`jq:${expression}`))

describe('buildPayload {now}', () => {
  it('stamps the override with the moment of the click, no form needed', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T21:30:05.123Z'))
    const action = restAction({ payloadToOverride: [{ name: 'metadata.annotations.recheck', value: '{now}' }] })

    expect(await buildPayload(action, {}, undefined, resolveJq)).toEqual({ metadata: { annotations: { recheck: '2026-12-14T21:30:05.123Z' } } })
  })

  it('a second click sends a new moment', async () => {
    vi.useFakeTimers()
    const action = restAction({ payloadToOverride: [{ name: 'at', value: '{now}' }] })
    vi.setSystemTime(new Date('2026-12-14T21:30:05.000Z'))
    const first = await buildPayload(action, {}, undefined, resolveJq)
    vi.setSystemTime(new Date('2026-12-14T21:30:09.000Z'))
    const second = await buildPayload(action, {}, undefined, resolveJq)

    expect(first).toEqual({ at: '2026-12-14T21:30:05.000Z' })
    expect(second).toEqual({ at: '2026-12-14T21:30:09.000Z' })
  })

  it('replaces the token inside a longer text, and with a form too', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T21:30:05.000Z'))
    const action = restAction({ payloadToOverride: [{ name: 'note', value: 'checked {now} by hand' }, { name: 'who', value: '${.user}' }] })

    expect(await buildPayload(action, {}, { user: 'ada' }, resolveJq)).toEqual({ note: 'checked 2026-12-14T21:30:05.000Z by hand', who: 'jq:${.user}' })
  })

  it('without the token an override is as it was (and without a form, still not applied)', async () => {
    const action = restAction({ payloadToOverride: [{ name: 'plain', value: 'x' }] })

    expect(await buildPayload(action, { keep: 1 }, undefined, resolveJq)).toEqual({ keep: 1 })
    expect(await buildPayload(action, { keep: 1 }, {}, resolveJq)).toEqual({ keep: 1, plain: 'x' })
  })
})
