import { first } from 'jq-wasm'
import { cloneDeep, get } from 'lodash'
import { describe, expect, it } from 'vitest'

import type { WidgetAction } from '../types/Widget'

import { buildPayloadDetailed } from './buildPayload'
import { MissingValueError } from './missingValue'
import data from './missingValue.cases.json'

/**
 * The name and namespace expressions of the write actions the portal ships, each time with one value they read left out
 * or empty. A case is one action's name and namespace overrides together; `sent` is what the write carries under `name`,
 * and null means that nothing is sent.
 */
interface Case {
  overrides: number[]
  values: number
  name: string
  sent: string | null
}

const { overrides } = data as { overrides: Array<{ name: string; value: string }> }
const values = data.values as Array<{ json: Record<string, unknown>; read: Record<string, unknown> }>

const run = async ({ name, overrides: used, values: at }: Case): Promise<string | null> => {
  const action = { id: 'a', payloadToOverride: used.map((index) => overrides.at(index)), type: 'rest' } as unknown as WidgetAction & { type: 'rest' }
  const { json, read } = cloneDeep(values.at(at)!)
  const jq = async (query: string, input: unknown): Promise<unknown> => first(input as object, query.replace(/^\$\{\s*/, '').replace(/\s*\}$/, ''))
  try {
    const { payload } = await buildPayloadDetailed(action, {}, json, jq, [], { index: 0, read })

    return String(get(payload, name))
  } catch (error) {
    if (error instanceof MissingValueError) { return null }
    throw error
  }
}

describe('a name or namespace built from a value that is left out or empty', () => {
  it('is not sent when it comes out empty or as no object can be called', async () => {
    const cases = data.cases as Case[]
    const got = await Promise.all(cases.map(run))
    const wrong = cases.flatMap((one, index) => (got[index] === one.sent ? [] : [`case ${index} ${one.name}: ${JSON.stringify(got[index])}, expected ${JSON.stringify(one.sent)}`]))
    expect(wrong).toEqual([])
    expect([cases.length, cases.filter(({ sent }) => sent === null).length]).toEqual([170, 120])
  })
})
