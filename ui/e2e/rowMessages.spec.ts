/**
 * ONE CONFIRMATION, A SENTENCE PER ROW (Table `rowActions` + `confirmation` with messages built from the row's values).
 * The sentence is chosen at the click, from the row that was clicked: a row with grants removed and a row with none each open
 * their own, also after the table is sorted, and a second click after the first (dialog closed, no reload) carries nothing of the
 * first row. Measured in the real built app with the real catalog text of the grants sentence.
 *
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, type Page, test } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const ph = (name: string) => ['$', '{', name, '}'].join('')
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const row = (user: string, removedAny: string, nothingAny: string, removed: string) => [
  cell('user', user), cell('removedAny', removedAny), cell('keptAny', 'no'), cell('nothingAny', nothingAny), cell('removed', removed), cell('kept', ''),
]

const widgetData = {
  actions: {
    rest: [{
      confirmation: {
        message: 'literal',
        messageKey: 'app.settings.users.delete-confirm-grants-summary',
        messageParams: { kept: ph('kept'), keptAny: ph('keptAny'), nothingAny: ph('nothingAny'), removed: ph('removed'), removedAny: ph('removedAny'), user: ph('user') },
        okLabel: 'Delete',
        title: 'Delete user?',
      },
      headers: [],
      id: 'delete',
      payload: { spec: { paused: true } },
      target: { apiVersion: 'v1', name: ph('user'), namespace: 'krateo-system', resource: 'users', verb: 'PATCH' },
      type: 'rest',
    }],
  },
  allowedResources: [],
  columns: [{ title: 'User', valueKey: 'user' }],
  dataSource: [row('zed', 'no', 'yes', ''), row('ada', 'yes', 'no', 'ada-admin')],
  rowActions: [{ actionId: 'delete', label: 'Delete' }],
  rowActionsDisplay: 'buttons',
}
const table = {
  apiVersion: api,
  kind: 'Table',
  metadata: { name: 'grants', namespace: 'krateo-system', uid: 'uid-grants' },
  spec: { widgetData },
  status: { resourcesRefs: { items: [] }, widgetData },
}
const shellData = { content: 'main', hasSider: false }
const shell = {
  apiVersion: api,
  kind: 'Layout',
  metadata: { name: 'app-shell', namespace: 'krateo-system', uid: 'uid-shell' },
  spec: { widgetData: shellData },
  status: { resourcesRefs: { items: [{ allowed: true, id: 'main', path: `/call?resource=tables&apiVersion=${api}&name=grants&namespace=krateo-system`, payload: {}, verb: 'GET' }] }, widgetData: shellData },
}
const fixtures: Record<string, unknown> = { 'app-shell': shell, grants: table }

const open = async (page: Page) => {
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
    if (route.request().method() !== 'GET') { return route.fulfill({ body: '{}', contentType: 'application/json', status: 201 }) }
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(2)
}

const NOTHING = 'No access grants are deleted with zed.'
const REMOVED = 'Access grants deleted with ada: ada-admin.'

/** Opens the Delete dialog of one row, reads it, and closes it again without confirming. */
const dialogText = async (page: Page, user: string) => {
  await page.locator('tbody tr.ant-table-row', { hasText: user }).getByRole('button', { name: 'Delete' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Delete user?')
  const text = await dialog.innerText()
  await dialog.getByRole('button', { name: /cancel/i }).click()
  await expect(dialog).toHaveCount(0)

  return text
}

test.describe('a table whose one confirmation reads the row', () => {
  test('each row opens its own sentence, in either order', async ({ page }) => {
    await open(page)
    expect(await dialogText(page, 'zed')).toContain(NOTHING)
    expect(await dialogText(page, 'ada')).toContain(REMOVED)
    expect(await dialogText(page, 'zed')).toContain(NOTHING)
  })

  test('after the table is sorted, each row still opens its own sentence', async ({ page }) => {
    await open(page)
    await page.locator('th.ant-table-column-has-sorters').first().click()
    expect(await dialogText(page, 'ada')).toContain(REMOVED)
    expect(await dialogText(page, 'zed')).toContain(NOTHING)
  })

  test('the second dialog carries nothing of the first row', async ({ page }) => {
    await open(page)
    await dialogText(page, 'ada')
    const second = await dialogText(page, 'zed')
    expect(second).not.toContain('ada')
    expect(second).not.toContain('Access grants deleted')
  })
})
