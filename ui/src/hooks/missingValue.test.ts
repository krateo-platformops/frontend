/* eslint-disable no-template-curly-in-string */
import { describe, expect, it } from 'vitest'

import type { WidgetAction } from '../types/Widget'

import { buildPayload } from './buildPayload'
import { MissingValueError } from './missingValue'

/** What `/jq` answers for each expression, by the expression itself. */
const answering = (answers: Record<string, unknown>) => (expression: string) => Promise.resolve(answers[expression])

const action = (name: string) => ({ id: 'a', payloadToOverride: [{ name, value: '${ x }' }], type: 'rest' }) as unknown as WidgetAction & { type: 'rest' }

const build = (name: string, answer: unknown) => buildPayload(action(name), {}, { typed: 'x' }, answering({ '${ x }': answer }))

describe('an override that computes the object’s name or namespace and comes back empty-handed', () => {
  it.each([null, undefined, 'null', 'undefined'])('sends nothing for %s', async (answer) => {
    await expect(build('metadata.name', answer)).rejects.toBeInstanceOf(MissingValueError)
    await expect(build('metadata.namespace', answer)).rejects.toBeInstanceOf(MissingValueError)
  })

  it('leaves an empty text, a name that only contains the word, and every other field as they were', async () => {
    await expect(build('metadata.name', '')).resolves.toMatchObject({ metadata: { name: '' } })
    await expect(build('metadata.name', 'null-handler')).resolves.toMatchObject({ metadata: { name: 'null-handler' } })
    await expect(build('spec.groups', null)).resolves.toMatchObject({ spec: { groups: null } })
  })
})
