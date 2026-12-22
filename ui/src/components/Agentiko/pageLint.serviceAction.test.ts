// @vitest-environment node
/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
/**
 * The page lint (the preview gate's and the builder gate's verdict on a draft) accepts a `service` action and refuses
 * one that carries an address. It judges against the widget's own schema, read from disk as the gate reads it, so
 * the schema IS the rule: a service is a NAME of an entry in the installation's configuration, a path is relative to
 * that entry's prefix, and nothing else a draft could write names a place to send the person's token.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { lintPageDrafts } from './pageLint'

const schemaFor = (kind: string): Record<string, unknown> => JSON.parse(readFileSync(join(__dirname, '../../widgets', kind === 'Listy' ? 'List' : kind, `${kind}.schema.json`), 'utf8')) as Record<string, unknown>

const lint = (service: Record<string, unknown>, kind = 'Button') => lintPageDrafts([{
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name: 'b' },
  spec: { widgetData: { actions: { service: [service] }, clickActionId: 'go', label: 'Go' } },
}], { pluralOf: () => 'buttons', schemaFor })

const OK = { id: 'go', method: 'DELETE', path: '/groups/${id}', service: 'groups', type: 'service' }

describe('the page lint and a service action', () => {
  it('accepts a service action, with and without a path, with a query and with causeLinks', async () => {
    expect(await lint(OK)).toEqual([])
    const { path: _omitted, ...noPath } = OK
    expect(await lint({ ...noPath, method: 'POST' })).toEqual([])
    expect(await lint({ ...OK, causeLinks: [{ path: '/groups/${field}', reason: 'Group' }], query: { people: '${people}' } })).toEqual([])
  })

  it.each([
    ['an address field', { ...OK, url: 'https://evil.example/x' }],
    ['a host field', { ...OK, host: 'evil.example' }],
    ['an endpoint field', { ...OK, endpoint: 'https://evil.example' }],
    ['a headers field', { ...OK, headers: [{ key: 'Authorization', value: 'x' }] }],
    ['a service that is an address', { ...OK, service: 'https://evil.example' }],
    ['a service that is a path', { ...OK, service: '/identity/v1' }],
    ['a service with a slash', { ...OK, service: 'a/b' }],
    ['an absolute URL as the path', { ...OK, path: 'https://evil.example/x' }],
    ['a protocol-relative path', { ...OK, path: '//evil.example/x' }],
    ['a path with a query', { ...OK, path: '/x?admin=true' }],
    ['a path with a fragment', { ...OK, path: '/x#y' }],
    ['a path with a backslash', { ...OK, path: '/x\\y' }],
    ['a path with whitespace', { ...OK, path: '/x y' }],
    ['a whole path computed by an expression', { ...OK, path: '${ .address }' }],
    ['no service', { id: 'go', method: 'DELETE', type: 'service' }],
    ['a method that is not a change', { ...OK, method: 'GET' }],
  ])('refuses %s', async (_name, service) => {
    expect(await lint(service as Record<string, unknown>)).not.toEqual([])
  })

  it('refuses the same in every widget that carries actions', async () => {
    await Promise.all(['Button', 'Card', 'Collapse', 'Form', 'Listy', 'Table'].map(async (kind) => {
      const bad = await lintPageDrafts([{ apiVersion: 'widgets.templates.krateo.io/v1beta1', kind, metadata: { name: 'w' }, spec: { widgetData: { actions: { service: [{ ...OK, url: 'https://evil.example' }] } } } }], { pluralOf: () => 'x', schemaFor })
      expect(bad.some((line) => /additional properties|must match/.test(line)), kind).toBe(true)
    }))
  })
})
