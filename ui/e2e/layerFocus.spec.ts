/**
 * WHAT OPENS OVER THE PAGE, FROM THE KEYBOARD: a drawer and a dialog that an action opens give the focus back to their button when they
 * close, and to the page's title when the button went with what was done in them; Escape closes a table's Export menu with the focus on its
 * button; and the page's landmarks can be told apart by name. Signed in; every backend is mocked with `page.route`, nothing leaves the machine.
 */
import { expect, type Page, test } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const call = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: call(resource, name), payload: {}, verb: 'GET' })
const opener = (name: string, type: 'openDrawer' | 'openModal', label: string) => widget('Button', name, {
  actions: { [type]: [{ id: 'open', resourceRefId: 'inside', title: label, type }] },
  clickActionId: 'open',
  label,
}, [ref('inside', 'paragraphs', 'inside')])

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  heading: widget('PageHeader', 'heading', { title: 'Groups' }),
  'in-dialog': opener('in-dialog', 'openModal', 'Give access'),
  'in-drawer': opener('in-drawer', 'openDrawer', 'Create a group'),
  inside: widget('Paragraph', 'inside', { text: 'What the action opened' }),
  'page-groups': widget('Flex', 'page-groups', { allowedResources: ['pageheaders', 'buttons', 'tables'], items: ['heading', 'in-drawer', 'in-dialog', 'rows'].map((resourceRefId) => ({ resourceRefId })), vertical: true },
    [ref('heading', 'pageheaders', 'heading'), ref('in-drawer', 'buttons', 'in-drawer'), ref('in-dialog', 'buttons', 'in-dialog'), ref('rows', 'tables', 'rows')]),
  rows: widget('Table', 'rows', { columns: [{ title: 'Group', valueKey: 'id' }], dataSource: [[{ kind: 'jsonSchemaType', stringValue: 'one', type: 'string', valueKey: 'id' }]] }),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'Groups', order: 1, page: 'groups', path: '/groups', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-groups')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

const open = async (page: Page) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.setViewportSize({ height: 800, width: 1440 })
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT: call('layouts', 'app-shell'), NAV: call('menus', 'sidebar-nav'), SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/groups')
  await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(1)
}

const LAYERS = [
  { button: 'Create a group', layer: '.ant-drawer-content-wrapper', name: 'drawer' },
  { button: 'Give access', layer: '.ant-modal', name: 'dialog' },
]

for (const { button, layer, name } of LAYERS) {
  test(`a ${name} closed with Escape or with its X gives the focus back to its button`, async ({ page }) => {
    await open(page)
    const trigger = page.getByRole('button', { exact: true, name: button })
    await trigger.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator(layer).getByText('What the action opened')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator(layer)).toBeHidden()
    await expect(trigger).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.locator(layer).getByText('What the action opened')).toBeVisible()
    await page.locator(layer).getByRole('button', { name: 'Close' }).click()
    await expect(page.locator(layer)).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test(`a ${name} whose button is gone puts the focus on the page's title`, async ({ page }) => {
    await open(page)
    const trigger = page.getByRole('button', { exact: true, name: button })
    await trigger.focus()
    await page.keyboard.press('Enter')
    await expect(page.locator(layer).getByText('What the action opened')).toBeVisible()
    await trigger.evaluate((element) => { element.remove() })
    await page.keyboard.press('Escape')
    await expect(page.locator(layer)).toBeHidden()
    await expect(page.getByRole('heading', { level: 1, name: 'Groups' })).toBeFocused()
  })
}

test('Escape closes the table’s Export menu and the focus is on its button', async ({ page }) => {
  await open(page)
  const trigger = page.getByRole('button', { exact: true, name: 'Export' })
  const menus = page.locator('.ant-dropdown:not(.ant-dropdown-hidden)')
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(menus.getByRole('menuitem', { name: 'CSV' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menus).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('no two landmarks of the page have the same role and name', async ({ page }) => {
  await open(page)
  const landmarks = await page.locator('aside:not([role="presentation"]), nav, main').evaluateAll((all) => all.filter((element) => element.getClientRects().length > 0).map((element) => `${element.tagName} ${element.getAttribute('aria-label') ?? ''}`))
  expect(landmarks.length).toBeGreaterThan(1)
  expect(new Set(landmarks).size).toBe(landmarks.length)
})
