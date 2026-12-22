/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
/**
 * A SERVICE ACTION: a change to a service of this platform with the person's token.
 *
 * A Table of groups. Delete goes to the service the install lists, under its prefix, with the row's own id and
 * `?people=` from the row, carrying the token in Authorization only. A refusal shows the action's sentence and what
 * stands in the way, linked where the action says; a service the install does not list is drawn disabled with its
 * reason. Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const SHOTS = process.env.SHOTS_DIR

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const row = (id: string, people: string) => [cell('id', id), cell('people', people)]

const table = {
  apiVersion: api,
  kind: 'Table',
  metadata: { name: 'groups', namespace: 'krateo-system', uid: 'uid-groups' },
  spec: {
    widgetData: {
      actions: {
        service: [
          {
            causeLinks: [{ parts: ['namespace', 'name'], path: '/rolebindings/${namespace}/${name}', reason: 'RoleBinding', split: '/' }],
            confirmation: { message: 'Removes ${id} for everyone in it.', okLabel: 'Delete', title: 'Delete ${id}?' },
            errorMessage: 'The group is still in use, so it was not deleted.',
            id: 'delete',
            method: 'DELETE',
            path: '/groups/${id}',
            query: { people: '${people}' },
            service: 'groups',
            successMessage: 'Group deleted.',
            type: 'service',
          },
          { id: 'audit', method: 'POST', path: '/audits/${id}', service: 'audit', type: 'service' },
        ],
      },
      allowedResources: [],
      columns: [{ title: 'Group', valueKey: 'id' }, { title: 'People', valueKey: 'people' }],
      dataSource: [row('orders-readers', '5'), row('payments', '2')],
      rowActions: [{ actionId: 'delete', label: 'Delete' }, { actionId: 'audit', disabledReason: 'Auditing is not set up on this installation.', label: 'Audit' }],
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
  status: { resourcesRefs: { items: [{ allowed: true, id: 'main', path: `/call?resource=tables&apiVersion=${api}&name=groups&namespace=krateo-system`, payload: {}, verb: 'GET' }] }, widgetData: { content: 'main', hasSider: false } },
}
const fixtures: Record<string, unknown> = { 'app-shell': shell, groups: { ...table, status: { resourcesRefs: { items: [] }, widgetData: table.spec.widgetData } } }

test('Delete goes to the listed service with the row\'s own values and the token in Authorization only; a refusal is shown by the action, with its causes', async ({ page }) => {
  const sent: { auth: string | undefined; cookie: string | undefined; method: string; url: string }[] = []
  const snowplow = 'http://localhost:4174/sp'
  await page.setViewportSize({ height: 600, width: 1000 })
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: {
        AUTHN_API_BASE_URL: `${snowplow}/authn`,
        EVENTS_API_BASE_URL: `${snowplow}/events`,
        EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`,
        INIT,
        SERVICE_ACTIONS: JSON.stringify({ groups: { prefix: '/groups/api/v1' } }),
        SNOWPLOW_API_BASE_URL: snowplow,
      },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const url = new URL(route.request().url())
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.route('**/groups/api/v1/**', (route) => {
    const request = route.request()
    const headers = request.headers()
    const url = new URL(request.url())
    sent.push({ auth: headers.authorization, cookie: headers.cookie, method: request.method(), url: `${url.pathname}${url.search}` })
    if (url.pathname.endsWith('/payments')) { return route.fulfill({ status: 204 }) }
    return route.fulfill({
      body: JSON.stringify({ details: { causes: [
        { field: 'orders/orders-readers', message: 'names this group', reason: 'RoleBinding' },
        { field: 'nightly-export', message: 'reads from it', reason: 'Job' },
      ] },
      message: 'in_use: 2 things use this group',
      reason: 'Conflict' }),
      contentType: 'application/json',
      headers: { 'Retry-After': '30' },
      status: 409,
    })
  })
  await page.goto('/')

  const rows = page.locator('tbody tr.ant-table-row')
  await expect(rows).toHaveCount(2)
  // The service the install does not list is drawn disabled, with its reason.
  await expect(rows.nth(0).getByRole('button', { name: 'Audit' })).toBeDisabled()
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/service-disabled.png` }) }

  await rows.nth(0).getByRole('button', { name: 'Delete' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Delete orders-readers?')
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByTestId('service-refusal')).toBeVisible()
  const refusal = page.getByTestId('service-refusal')
  await expect(refusal).toContainText('The group is still in use, so it was not deleted.')
  await expect(refusal).toContainText('Try again in 30 seconds.')
  await expect(refusal.getByRole('link', { name: 'orders/orders-readers' })).toHaveAttribute('href', '/rolebindings/orders/orders-readers')
  await expect(refusal.getByRole('link', { name: 'nightly-export' })).toHaveCount(0)
  await expect(refusal).not.toContainText('in_use')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/service-refused.png` }) }

  await rows.nth(1).getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Group deleted.')).toBeVisible()
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/service-deleted.png` }) }

  expect(sent.map((request) => `${request.method} ${request.url}`)).toEqual([
    'DELETE /groups/api/v1/groups/orders-readers?people=5',
    'DELETE /groups/api/v1/groups/payments?people=2',
  ])
  expect(sent.every((request) => request.auth === 'Bearer SYNTHETIC-TOKEN-never-leaves' && request.cookie === undefined)).toBe(true)
})
