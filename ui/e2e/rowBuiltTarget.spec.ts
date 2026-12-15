/* eslint-disable no-await-in-loop, no-template-curly-in-string -- two rows are driven in turn, and `${field}` is the placeholder syntax under test */
/**
 * A ROW ACTION WRITES TO THE ROW'S OWN OBJECT.
 *
 * A list of mixed kinds (the Compositions list) has one Pause action. Its `target` is built from the row
 * (apiVersion, resource, name, namespace), so each row's Pause goes to that row's object; a row that does
 * not carry all four gets no Pause. The action names no ref: the target is the whole destination.
 *
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const row = (name: string, resource: string, apiVersion: string, namespace?: string) => [cell('name', name), cell('resource', resource), cell('apiVersion', apiVersion), ...(namespace ? [cell('namespace', namespace)] : [])]

const table = {
  apiVersion: api,
  kind: 'Table',
  metadata: { name: 'mixed', namespace: 'krateo-system', uid: 'uid-mixed' },
  spec: {
    widgetData: {
      actions: {
        rest: [{
          confirmation: { message: 'Krateo stops reconciling ${name}.', okLabel: 'Pause', title: 'Pause ${name}?' },
          headers: [],
          id: 'pause',
          payload: { spec: { paused: true } },
          target: { apiVersion: '${apiVersion}', name: '${name}', namespace: '${namespace}', resource: '${resource}', verb: 'PATCH' },
          type: 'rest',
        }],
      },
      allowedResources: [],
      columns: [{ title: 'Name', valueKey: 'name' }],
      dataSource: [
        row('storefront', 'webapps', 'composition.krateo.io/v1-2-0', 'shop'),
        row('orders-db', 'postgresdatabases', 'composition.krateo.io/v1-0-3', 'shop'),
        row('no-namespace', 'webapps', 'composition.krateo.io/v1-2-0'),
      ],
      rowActions: [{ actionId: 'pause', label: 'Pause' }],
      rowActionsDisplay: 'buttons',
    },
  },
  status: { resourcesRefs: { items: [] } },
}
const shell = {
  apiVersion: api,
  kind: 'Layout',
  metadata: { name: 'app-shell', namespace: 'krateo-system', uid: 'uid-shell' },
  spec: { widgetData: { content: 'main', hasSider: false } },
  status: { resourcesRefs: { items: [{ allowed: true, id: 'main', path: `/call?resource=tables&apiVersion=${api}&name=mixed&namespace=krateo-system`, payload: {}, verb: 'GET' }] }, widgetData: { content: 'main', hasSider: false } },
}
const fixtures: Record<string, unknown> = { 'app-shell': shell, mixed: { ...table, status: { resourcesRefs: { items: [] }, widgetData: table.spec.widgetData } } }

test('each row\'s Pause writes to that row\'s own object, and a row that cannot name it has no Pause', async ({ page }) => {
  const writes: { body: unknown; url: string }[] = []
  const snowplow = 'http://localhost:4174/sp'
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'PATCH') {
      writes.push({ body: request.postDataJSON() as unknown, url: `${url.pathname}${url.search}` })
      return route.fulfill({ body: JSON.stringify({ metadata: { name: 'x' } }), contentType: 'application/json', status: 200 })
    }
    if (request.method() !== 'GET') { return route.fulfill({ body: '{}', contentType: 'application/json', status: 201 }) }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')

  const rows = page.locator('tbody tr.ant-table-row')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0).getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(rows.nth(1).getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(rows.nth(2).getByRole('button', { name: 'Pause' })).toHaveCount(0)

  for (const [index, name] of [[0, 'storefront'], [1, 'orders-db']] as const) {
    await rows.nth(index).getByRole('button', { name: 'Pause' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(`Pause ${name}?`)
    await dialog.getByRole('button', { name: 'Pause' }).click()
    await expect.poll(() => writes.length).toBe(index + 1)
  }

  const [first, second] = writes.map((write) => new URL(`http://x${write.url}`))
  expect(first.searchParams.get('resource')).toBe('webapps')
  expect(first.searchParams.get('name')).toBe('storefront')
  expect(first.searchParams.get('namespace')).toBe('shop')
  expect(first.searchParams.get('apiVersion')).toBe('composition.krateo.io/v1-2-0')
  expect(second.searchParams.get('resource')).toBe('postgresdatabases')
  expect(second.searchParams.get('name')).toBe('orders-db')
  expect(writes[0].body).toEqual({ spec: { paused: true } })
})
