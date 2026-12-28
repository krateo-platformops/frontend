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

  it.each(['', 'orders-', '-viewer', 'demo/orders', 'two words', 'a'.repeat(254)])('sends nothing for the name %j', async (answer) => {
    await expect(build('metadata.name', answer)).rejects.toBeInstanceOf(MissingValueError)
  })

  it.each(['', 'Demo', 'team.a', 'demo-', 'a'.repeat(64)])('sends nothing for the namespace %j', async (answer) => {
    await expect(build('metadata.namespace', answer)).rejects.toBeInstanceOf(MissingValueError)
  })

  it('sends a name a kind may have, and leaves every other field as it was', async () => {
    for (const name of ['null-handler', 'system:viewer', 'Admins', 'orders.v2', 'krateo-access--demo']) {
      // eslint-disable-next-line no-await-in-loop
      await expect(build('metadata.name', name)).resolves.toMatchObject({ metadata: { name } })
    }
    await expect(build('metadata.name', 'null-handler')).resolves.toMatchObject({ metadata: { name: 'null-handler' } })
    await expect(build('spec.groups', null)).resolves.toMatchObject({ spec: { groups: null } })
    await expect(build('spec.name', '')).resolves.toMatchObject({ spec: { name: '' } })
  })

  it('checks what an override writes as the whole metadata', async () => {
    await expect(build('metadata', { name: 'orders-' })).rejects.toBeInstanceOf(MissingValueError)
    await expect(build('metadata', { labels: { team: 'a' } })).resolves.toMatchObject({ metadata: { labels: { team: 'a' } } })
  })

  it('lets the API server choose a name: an empty one beside a generateName', async () => {
    const named = (name: string, generateName: string) => buildPayload(action('metadata.name'), { metadata: { generateName } }, { typed: 'x' }, answering({ '${ x }': name }))
    await expect(named('', 'orders-')).resolves.toMatchObject({ metadata: { generateName: 'orders-', name: '' } })
    await expect(named('', '')).rejects.toBeInstanceOf(MissingValueError)
  })
})
