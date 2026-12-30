/* eslint-disable no-template-curly-in-string -- override values carry ${…} jq expressions as text */
/**
 * frontend#1558: a widget with no form (a Button, a Card) fires a rest action with no submitted values. Its
 * payloadToOverride is applied all the same: fixed values as written, `${…}` expressions read an empty object,
 * as a `service` action already did. Before, only `{now}` and `{unix}` were applied and the rest silently dropped.
 */
import { describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { buildPayload } from './buildPayload'

describe('buildPayload with no submitted values', () => {
  it('applies fixed values and expressions over the payload', async () => {
    const resolveJq = vi.fn((expression: string, values: Record<string, unknown>) => Promise.resolve(`jq:${expression}:${JSON.stringify(values)}`))
    const action = restAction({
      payload: { data: { expression: 'from payload', fixed: 'from payload', kept: 'from payload' } },
      payloadToOverride: [
        { name: 'data.fixed', value: 'from payloadToOverride' },
        { name: 'data.expression', value: '${ "from " + "payloadToOverride" }' },
      ],
    })

    expect(await buildPayload(action, {}, undefined, resolveJq)).toEqual({
      data: { expression: 'jq:${ "from " + "payloadToOverride" }:{"json":{}}', fixed: 'from payloadToOverride', kept: 'from payload' },
    })
    expect(resolveJq).toHaveBeenCalledTimes(1)
  })

  it('still refuses an expression that names the object and comes back empty', async () => {
    const action = restAction({ payloadToOverride: [{ name: 'metadata.name', value: '${ .name }' }] })

    await expect(buildPayload(action, {}, undefined, () => Promise.resolve(null))).rejects.toThrow()
  })
})
