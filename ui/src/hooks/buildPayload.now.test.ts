/* eslint-disable no-template-curly-in-string -- override values carry ${…} jq expressions and the {now} token as text */
/**
 * `{unix}` too: the same moment as whole unix seconds, for a name the click makes unique. A time or a name that a widgetDataTemplate
 * computed with jq's `now` is the moment snowplow resolved the widget, and that answer is stored until an object behind it changes:
 * two clicks on the same widget answer would send the same value (a second restart that restarts nothing, two requests with one name).
 *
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

  it('without the token an override is as it was, with or without a form (frontend#1558)', async () => {
    const action = restAction({ payloadToOverride: [{ name: 'plain', value: 'x' }] })

    expect(await buildPayload(action, { keep: 1 }, undefined, resolveJq)).toEqual({ keep: 1, plain: 'x' })
    expect(await buildPayload(action, { keep: 1 }, {}, resolveJq)).toEqual({ keep: 1, plain: 'x' })
  })
})

describe('buildPayload {unix}', () => {
  it('writes the whole seconds of the click, and the SAME instant as {now} in the same send', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T21:30:05.999Z'))
    const action = restAction({ payloadToOverride: [{ name: 'metadata.name', value: 'web-apply-{unix}' }, { name: 'spec.ref', value: 'web-apply-{unix}' }, { name: 'spec.at', value: '{now}' }] })

    expect(await buildPayload(action, {}, undefined, resolveJq)).toEqual({
      metadata: { name: 'web-apply-1797283805' },
      spec: { at: '2026-12-14T21:30:05.999Z', ref: 'web-apply-1797283805' },
    })
  })

  it('two clicks on the same widget answer send two different names (control: a fixed name sends the same twice)', async () => {
    vi.useFakeTimers()
    const click = restAction({ payloadToOverride: [{ name: 'metadata.name', value: 'zr-ada-{unix}' }] })
    const fixed = restAction({ payloadToOverride: [{ name: 'metadata.name', value: 'zr-ada-1797283805' }] })
    vi.setSystemTime(new Date('2026-12-14T21:30:05.000Z'))
    const first = await buildPayload(click, {}, {}, resolveJq)
    const firstFixed = await buildPayload(fixed, {}, {}, resolveJq)
    vi.setSystemTime(new Date('2026-12-14T21:30:07.000Z'))
    const second = await buildPayload(click, {}, {}, resolveJq)
    const secondFixed = await buildPayload(fixed, {}, {}, resolveJq)

    expect(first).not.toEqual(second)
    expect(firstFixed).toEqual(secondFixed)
  })

  it('a ${…} expression is left to the jq call, and text without the token is as it was', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T21:30:05.000Z'))
    const action = restAction({ payloadToOverride: [{ name: 'a', value: '${ "x-{unix}" }' }, { name: 'b', value: 'plain' }] })

    expect(await buildPayload(action, {}, {}, resolveJq)).toEqual({ a: 'jq:${ "x-{unix}" }', b: 'plain' })
  })
})
