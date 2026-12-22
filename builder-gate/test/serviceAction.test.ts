/**
 * A `service` action in a page draft (frontend#1434): the gate takes the widget schemas from ui/src/widgets, so a draft
 * with a valid service action is accepted and one that carries an address is refused. A service is a NAME of an entry in
 * the installation's configuration, and the path is relative to that entry's prefix; nothing a draft writes names a
 * place to send the person's token.
 */
/* eslint-disable no-template-curly-in-string -- `${id}` is the placeholder syntax under test */
import { describe, expect, it } from 'vitest'

import { byKind, example, objAt, run } from './helpers'

const withServiceAction = (action: Record<string, unknown>) => {
  const draft = example()
  const widgetData = objAt(byKind(draft, 'Table'), 'spec', 'widgetData')
  widgetData.actions = { service: [action] }
  widgetData.rowActions = [{ actionId: 'delete-group', label: 'Delete' }]
  return draft
}

const DELETE_GROUP = { id: 'delete-group', method: 'DELETE', path: '/groups/${id}', query: { people: '${people}' }, service: 'groups', type: 'service' }

describe('a service action in a draft', () => {
  it('is accepted when it names a service and a relative path (the page is otherwise unchanged)', async () => {
    const envelope = await run(withServiceAction(DELETE_GROUP))
    expect(envelope.steps.flatMap((step) => step.problems)).toEqual([])
    expect(envelope.ok).toBe(true)
  })

  it('and so is one with no path, which goes to the service itself', async () => {
    const { path: _omitted, ...noPath } = DELETE_GROUP
    expect((await run(withServiceAction({ ...noPath, method: 'POST' }))).ok).toBe(true)
  })

  it.each([
    ['a service that is an address', { ...DELETE_GROUP, service: 'https://evil.example/api' }],
    ['an address field', { ...DELETE_GROUP, url: 'https://evil.example/api' }],
    ['an absolute URL as the path', { ...DELETE_GROUP, path: 'https://evil.example/groups' }],
    ['a protocol-relative path', { ...DELETE_GROUP, path: '//evil.example/groups' }],
  ])('is refused with %s', async (_name, action) => {
    const envelope = await run(withServiceAction(action))
    expect(envelope.ok).toBe(false)
    expect(envelope.steps.flatMap((step) => step.problems).length).toBeGreaterThan(0)
  })
})
