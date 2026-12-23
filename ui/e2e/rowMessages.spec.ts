/**
 * ONE CONFIRMATION, A SENTENCE PER ROW (Table `rowActions` + `confirmation` with messages built from the row's values).
 * The sentence is chosen at the click, from the row that was clicked: a row with grants removed and a row with none each open
 * their own, also after the table is sorted, and a second click after the first (dialog closed, no reload) carries nothing of the
 * first row. Measured in the real built app with the real catalog text. The widget data is mocked with `page.route`.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const refTo = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const ph = (name: string) => ['$', '{', name, '}'].join('')
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const table = {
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
      resourceRefId: 'delete-ref',
      type: 'rest',
    }],
  },
  allowedResources: [],
  columns: [{ title: 'User', valueKey: 'user' }],
  dataSource: [
    [cell('user', 'zed'), cell('removedAny', 'no'), cell('keptAny', 'no'), cell('nothingAny', 'yes'), cell('removed', ''), cell('kept', '')],
    [cell('user', 'ada'), cell('removedAny', 'yes'), cell('keptAny', 'no'), cell('nothingAny', 'no'), cell('removed', 'ada-admin'), cell('kept', '')],
  ],
  rowActions: [{ actionId: 'delete', label: 'Delete' }],
  rowActionsDisplay: 'buttons',
}
const fixtures: Record<string, unknown> = {
  'grants-table': widget('Table', 'grants-table', table, [{ allowed: true, id: 'delete-ref', path: '/call?resource=users&apiVersion=v1&name=x&namespace=krateo-system', payload: {}, verb: 'DELETE' }]),
  'page-grants': widget('Flex', 'page-grants', { allowedResources: ['tables'], items: [{ resourceRefId: 'grants-table' }], vertical: true }, [refTo('grants-table', 'tables', 'grants-table')]),
}

const open = async (page: Page, route: string) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (target) => target.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (target) => {
    const body = fixtures[new URL(target.request().url()).searchParams.get('name') ?? '']
    return target.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(route)
  await expect(page.getByText('zed')).toBeVisible()
}

const NOTHING = 'No access grants are deleted with zed.'
const REMOVED = 'Access grants deleted with ada: ada-admin.'

const dialogText = async (page: Page, user: string) => {
  await page.locator('tbody tr', { hasText: user }).getByRole('button', { name: 'Delete' }).click()
  const dialog = page.locator('.ant-modal-confirm, .ant-modal').last()
  await expect(dialog).toBeVisible()
  const text = (await dialog.innerText())
  await page.keyboard.press('Escape')
  await expect(page.locator('.ant-modal-confirm, .ant-modal').filter({ hasText: 'Delete user?' })).toBeHidden()
  return text
}

test.describe('a table whose one confirmation reads the row', () => {
  test('each row opens its own sentence, in either order', async ({ page }) => {
    await open(page, '/public/grants')
    expect(await dialogText(page, 'zed')).toContain(NOTHING)
    expect(await dialogText(page, 'ada')).toContain(REMOVED)
    expect(await dialogText(page, 'zed')).toContain(NOTHING)
  })

  test('after the table is sorted, each row still opens its own sentence', async ({ page }) => {
    await open(page, '/public/grants')
    await page.locator('th.ant-table-column-has-sorters').first().click()
    expect(await dialogText(page, 'ada')).toContain(REMOVED)
    expect(await dialogText(page, 'zed')).toContain(NOTHING)
  })

  test('the second dialog carries nothing of the first row', async ({ page }) => {
    await open(page, '/public/grants')
    await dialogText(page, 'ada')
    const second = await dialogText(page, 'zed')
    expect(second).not.toContain('ada')
    expect(second).not.toContain('Access grants deleted')
  })
})
