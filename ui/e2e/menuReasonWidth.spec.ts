/**
 * A row menu that shows why an action is greyed: the reason wraps at a reading width (one rule in RowActions'
 * ReasonNote.module.css, for every menu built by menuItems), so on a wide window the menu is a narrow column and not one
 * line across the page; on a phone it still fits the window. A short reason stays one line; a menu with no reason is as it was.
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const SHOTS = process.env.SHOTS_DIR
const LONG = 'You cannot audit this row because the audit service has not been set up on this installation yet, and an administrator has to switch it on in the platform settings first.'
const SHORT = 'Not set up here.'

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const row = (id: string, lockAudit: string, lockExport: string, lockArchive = 'false') => [cell('id', id), cell('lockAudit', lockAudit), cell('lockExport', lockExport), cell('lockArchive', lockArchive)]

const widgetData = {
  actions: {},
  allowedResources: [],
  columns: [{ title: 'Group', valueKey: 'id' }],
  dataSource: [row('long-reason', 'true', 'false'), row('short-reason', 'false', 'true'), row('no-reason', 'false', 'false'), row('grouped-reason', 'true', 'false', 'true')],
  rowActions: [
    { actionId: 'open', label: 'Open' },
    { actionId: 'audit', disabledReason: LONG, disabledWhenKey: 'lockAudit', label: 'Audit' },
    { actionId: 'archive', disabledReason: LONG, disabledWhenKey: 'lockArchive', label: 'Archive' },
    { actionId: 'export', disabledReason: SHORT, disabledWhenKey: 'lockExport', label: 'Export' },
  ],
}
const table = { apiVersion: api, kind: 'Table', metadata: { name: 'groups', namespace: 'krateo-system', uid: 'uid-groups' }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } }
const shell = {
  apiVersion: api,
  kind: 'Layout',
  metadata: { name: 'app-shell', namespace: 'krateo-system', uid: 'uid-shell' },
  spec: { widgetData: { content: 'main', hasSider: false } },
  status: { resourcesRefs: { items: [{ allowed: true, id: 'main', path: `/call?resource=tables&apiVersion=${api}&name=groups&namespace=krateo-system`, payload: {}, verb: 'GET' }] }, widgetData: { content: 'main', hasSider: false } },
}
const fixtures: Record<string, unknown> = { 'app-shell': shell, groups: table }

const open = async (page: Page, width: number): Promise<void> => {
  const snowplow = 'http://localhost:4174/sp'
  await page.setViewportSize({ height: 900, width })
  await page.addInitScript(() => { window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN', user: { displayName: 'Ada', username: 'ada' } })) })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({ api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow }, params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' } }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(4)
}

/** How many lines a block of text is drawn on, and its width in units of its own font size. */
const shape = (page: Page, text: string) => page.locator('.ant-dropdown:not(.ant-dropdown-hidden)').getByText(text, { exact: true }).evaluate((element) => {
  const range = document.createRange()
  range.selectNodeContents(element)
  const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size
  const menu = element.closest('.ant-dropdown-menu')!.getBoundingClientRect()
  return { em: element.getBoundingClientRect().width / parseFloat(getComputedStyle(element).fontSize), lines, menuRight: menu.right, menuWidth: menu.width }
})

const menuOf = async (page: Page, rowIndex: number): Promise<void> => {
  const row = page.locator('tbody tr.ant-table-row').nth(rowIndex)
  await row.getByRole('button', { name: 'Row actions' }).click()
  // The menu that is open now (antd keeps the ones closed before in the page, hidden), after its opening animation: measured at rest.
  await expect(page.locator('.ant-dropdown:not(.ant-dropdown-hidden) .ant-dropdown-menu')).toBeVisible()
  await page.waitForFunction(() => document.getAnimations().length === 0)
}

/** Closes the open menu and waits until antd has hidden it, so the next one is the only open menu. */
const closeMenu = async (page: Page): Promise<void> => {
  await page.keyboard.press('Escape')
  await expect(page.locator('.ant-dropdown:not(.ant-dropdown-hidden)')).toHaveCount(0)
}

for (const width of [1240, 390]) {
  test(`a long reason wraps at a reading width, a short one stays on a line, no reason changes nothing (${width} px)`, async ({ page }) => {
    await open(page, width)

    await menuOf(page, 0)
    const long = await shape(page, LONG)
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/menu-reason-long-w${width}.png` }) }
    expect(long.lines, 'the long reason wraps').toBeGreaterThanOrEqual(2)
    expect(long.em, 'at a reading width (em of its own text)').toBeLessThanOrEqual(34)
    expect(long.menuRight, 'inside the window').toBeLessThanOrEqual(width)
    await closeMenu(page)

    await menuOf(page, 1)
    const short = await shape(page, SHORT)
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/menu-reason-short-w${width}.png` }) }
    expect(short.lines, 'the short reason is one line').toBe(1)
    await closeMenu(page)

    await menuOf(page, 2)
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/menu-reason-none-w${width}.png` }) }
    const items = page.locator('.ant-dropdown:not(.ant-dropdown-hidden) .ant-dropdown-menu-item')
    await expect(items).toHaveCount(4)
    await closeMenu(page)

    // Two neighbouring entries with the same reason: it stands once, as the heading of their group, and wraps the same way.
    await menuOf(page, 3)
    const grouped = await shape(page, LONG)
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/menu-reason-group-w${width}.png` }) }
    expect(grouped.lines, 'the shared reason wraps').toBeGreaterThanOrEqual(2)
    expect(grouped.em, 'at a reading width').toBeLessThanOrEqual(34)
    expect(grouped.menuRight, 'inside the window').toBeLessThanOrEqual(width)
    await closeMenu(page)

    await menuOf(page, 2)
    for (const maxWidth of await items.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).maxWidth))) { expect(maxWidth).toBe('none') }
  })
}
