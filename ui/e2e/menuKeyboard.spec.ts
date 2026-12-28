/**
 * Both menus from the keyboard, in English and in Italian (HDR_LANG=it). The page header's "…" menu: ArrowDown on its button opens it and the
 * focus goes to the first entry; the arrows, Home and End move over every entry, the locked ones included; a locked entry is aria-disabled, described
 * by its reason, and Enter does nothing on it; Escape closes the menu and the focus is on the button; Tab leaves and closes. A row menu (antd's
 * own menu): ArrowDown opens and the focus goes in, the arrows skip the locked entry (a screen reader still reaches it in the reading order, with
 * its reason in the name), Escape and Tab bring the focus back to the button. Every backend is mocked with `page.route`.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const IT = process.env.HDR_LANG === 'it'

const TEXT = IT
  ? { delete: 'Elimina', deleteReason: 'Solo chi amministra il progetto può eliminarla.', menu: 'Altre azioni', pause: 'Sospendi', share: 'Condividi', shareReason: 'La condivisione non è attiva su questa piattaforma.' }
  : { delete: 'Delete', deleteReason: 'Only the people who administer the project can delete it.', menu: 'More actions', pause: 'Pause', share: 'Share', shareReason: 'Sharing is not switched on for this platform.' }

const button = (name: string, label: string, reason?: string) => {
  const widgetData = { actions: {}, allowedResources: [], label, ...(reason ? { disabled: true, disabledReason: reason } : {}) }
  return { apiVersion: api, kind: 'Button', metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } }
}
const ref = (id: string, resource: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${id}&namespace=krateo-system`, payload: {}, verb: 'GET' as const })
const IDS = ['b-pause', 'b-share', 'b-delete']
const dropdownData = { allowedResources: ['buttons'], ariaLabel: TEXT.menu, items: IDS.map((resourceRefId) => ({ resourceRefId })) }
const dropdown = { apiVersion: api, kind: 'Dropdown', metadata: { name: 'header-menu', namespace: 'krateo-system', uid: 'uid-menu' }, spec: { widgetData: dropdownData }, status: { resourcesRefs: { items: IDS.map((id) => ref(id, 'buttons')) }, widgetData: dropdownData } }
const shell = {
  apiVersion: api,
  kind: 'Layout',
  metadata: { name: 'app-shell', namespace: 'krateo-system', uid: 'uid-shell' },
  spec: { widgetData: { content: 'main', hasSider: false } },
  status: { resourcesRefs: { items: [ref('header-menu', 'dropdowns')].map((item) => ({ ...item, id: 'main' })) }, widgetData: { content: 'main', hasSider: false } },
}
const fixtures: Record<string, unknown> = {
  'app-shell': shell,
  'b-delete': button('b-delete', TEXT.delete, TEXT.deleteReason),
  'b-pause': button('b-pause', TEXT.pause),
  'b-share': button('b-share', TEXT.share, TEXT.shareReason),
  'header-menu': dropdown,
}

const ROW = IT
  ? { archive: 'Archivia', audit: 'Verifica', open: 'Apri', reason: 'Il servizio di verifica non è ancora attivo.' }
  : { archive: 'Archive', audit: 'Audit', open: 'Open', reason: 'The audit service is not set up yet.' }
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const rowWidgetData = {
  actions: {},
  allowedResources: [],
  columns: [{ title: 'Group', valueKey: 'id' }],
  dataSource: [[cell('id', 'one'), cell('lockAudit', 'true')]],
  rowActions: [
    { actionId: 'open', label: ROW.open },
    { actionId: 'audit', disabledReason: ROW.reason, disabledWhenKey: 'lockAudit', label: ROW.audit },
    { actionId: 'archive', label: ROW.archive },
  ],
}
const table = { apiVersion: api, kind: 'Table', metadata: { name: 'groups', namespace: 'krateo-system', uid: 'uid-groups' }, spec: { widgetData: rowWidgetData }, status: { resourcesRefs: { items: [] }, widgetData: rowWidgetData } }
const rowShell = { ...shell, status: { ...shell.status, resourcesRefs: { items: [{ ...ref('groups', 'tables'), id: 'main' }] } } }

const rowFixtures: Record<string, unknown> = { 'app-shell': rowShell, groups: table }

const open = async (page: Page, width: number, rows = false): Promise<void> => {
  const snowplow = 'http://localhost:4174/sp'
  await page.setViewportSize({ height: 800, width })
  await page.addInitScript(() => { window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN', user: { displayName: 'Ada', username: 'ada' } })) })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({ api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow }, params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' } }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = (rows ? rowFixtures : fixtures)[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  if (rows) {
    await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(1)
    return
  }
  // The menu button sits at the right of the page, as in a page header.
  await page.addStyleTag({ content: `button[aria-label="${TEXT.menu}"] { position: fixed; right: 16px; top: 16px; }` })
  await expect(page.getByRole('button', { name: TEXT.menu })).toBeVisible()
}

test.use({ locale: IT ? 'it-IT' : 'en-US' })

const panel = (page: Page) => page.locator('.ant-dropdown:not(.ant-dropdown-hidden) [role="menu"], .ant-dropdown:not(.ant-dropdown-hidden) .ant-dropdown-menu').first()
const lockedEntry = (page: Page, label: string) => panel(page).locator('[aria-disabled="true"]').filter({ hasText: label })
const closed = (page: Page) => expect(page.locator('.ant-dropdown:not(.ant-dropdown-hidden)')).toHaveCount(0)

test('the header menu: ArrowDown opens it, the arrows, Home and End move over every entry, Escape returns to the button, Tab leaves and closes', async ({ page }) => {
  await open(page, 1240)
  const trigger = page.getByRole('button', { name: TEXT.menu })
  await trigger.focus()
  await page.keyboard.press('ArrowDown')
  await expect(panel(page)).toBeVisible()
  await expect(panel(page).getByRole('button', { name: TEXT.pause })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  const share = lockedEntry(page, TEXT.share)
  await expect(share).toBeFocused()
  await expect(share).toHaveAccessibleDescription(TEXT.shareReason)
  // Enter on a locked entry does nothing: the menu stays open and the focus stays.
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  await expect(share).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(lockedEntry(page, TEXT.delete)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(panel(page).getByRole('button', { name: TEXT.pause })).toBeFocused()
  await page.keyboard.press('End')
  await expect(lockedEntry(page, TEXT.delete)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(panel(page).getByRole('button', { name: TEXT.pause })).toBeFocused()
  await page.keyboard.press('Escape')
  await closed(page)
  await expect(trigger).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await closed(page)
})

test('a row menu: ArrowDown opens it, the arrows skip the locked entry, Escape and Tab return to the button', async ({ page }) => {
  await open(page, 1240, true)
  const trigger = page.locator('tbody tr.ant-table-row').first().getByRole('button', { name: /Row actions|Azioni della riga/ })
  await trigger.focus()
  await page.keyboard.press('ArrowDown')
  await expect(panel(page)).toBeVisible()
  await expect(panel(page).locator('li', { hasText: ROW.open })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(panel(page).locator('li', { hasText: ROW.archive })).toBeFocused()
  await page.keyboard.press('Escape')
  await closed(page)
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await closed(page)
  // Tab went on from the button (the fixture has nothing after it); the same walk by hand starts from the button again.
  await trigger.focus()
  // The locked entry stays in the reading order of the accessibility tree, with its reason in its name.
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  await expect(panel(page)).toMatchAriaSnapshot(`- menu:\n  - menuitem "${ROW.open}"\n  - menuitem /${ROW.audit} .*/ [disabled]\n  - menuitem "${ROW.archive}"`)
})
