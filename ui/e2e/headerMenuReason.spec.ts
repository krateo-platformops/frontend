/**
 * The page header's "…" menu (the Dropdown widget holding Button widgets): an entry that is locked says why under its label, as text,
 * the way a row menu does, and the entry is tied to that text (aria-describedby). On a phone nobody can hover, so a reason that
 * lives only in a tooltip is never read. A free entry has no such text. Signed in; every backend is mocked with `page.route`.
 * With SHOTS_DIR set it writes the pictures (HDR_LANG=it draws the texts in Italian).
 */
import { expect, test, type Locator, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const SHOTS = process.env.SHOTS_DIR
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

const open = async (page: Page, width: number): Promise<void> => {
  const snowplow = 'http://localhost:4174/sp'
  await page.setViewportSize({ height: 800, width })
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
  // The menu button sits at the right of the page, as in a page header.
  await page.addStyleTag({ content: `button[aria-label="${TEXT.menu}"] { position: fixed; right: 16px; top: 16px; }` })
  await expect(page.getByRole('button', { name: TEXT.menu })).toBeVisible()
}

/** A locked entry: its reason is text under its label, inside the window, and the entry is described by it. */
const expectLocked = async (panel: Locator, label: string, reason: string, width: number): Promise<void> => {
  // The entry is the wrapper (it takes the focus); the button inside is its drawing, disabled.
  const entry = panel.locator('[data-menu-locked]').filter({ hasText: label })
  const drawing = entry.locator('button')
  await expect(entry).toHaveAttribute('aria-disabled', 'true')
  await expect(drawing).toBeDisabled()
  // The reason is written in the menu without hovering anything: on a phone there is no hover.
  const text = entry.getByText(reason, { exact: true })
  await expect(text, `${label}: the reason is text in the menu`).toBeVisible()
  const drawingBox = await drawing.boundingBox()
  const textBox = await text.boundingBox()
  const panelBox = await panel.boundingBox()
  expect(textBox!.y, `${label}: the reason is under the entry`).toBeGreaterThanOrEqual(drawingBox!.y + drawingBox!.height - 1)
  expect(panelBox!.x, 'the menu is inside the window (left)').toBeGreaterThanOrEqual(0)
  expect(panelBox!.x + panelBox!.width, 'the menu is inside the window (right)').toBeLessThanOrEqual(width)
  // Tied to the entry: a screen reader reads it with the entry's name.
  await expect(entry).toHaveAccessibleDescription(reason)
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1240, 390]) {
    test.describe(`${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme })

      test('a locked entry says why under its label, tied to the entry; a free entry has no such text', async ({ page }) => {
        await open(page, width)
        await page.getByRole('button', { name: TEXT.menu }).click()
        const panel = page.locator('.ant-dropdown:not(.ant-dropdown-hidden) [role="menu"]')
        await expect(panel).toBeVisible()
        await page.waitForFunction(() => document.getAnimations().length === 0)
        if (SHOTS) { await page.screenshot({ path: `${SHOTS}/header-menu-${IT ? 'it' : 'en'}-${scheme}-w${width}.png` }) }

        await expectLocked(panel, TEXT.share, TEXT.shareReason, width)
        await expectLocked(panel, TEXT.delete, TEXT.deleteReason, width)

        const free = panel.getByRole('button', { name: TEXT.pause })
        await expect(free).toBeEnabled()
        expect(await free.getAttribute('aria-describedby'), 'a free entry is described by nothing').toBeNull()
      })
    })
  }
}

test('the menu opens from the keyboard, and the locked entries are described by their reasons', async ({ page }) => {
  await open(page, 1240)
  await page.getByRole('button', { name: TEXT.menu }).focus()
  await page.keyboard.press('Enter')
  const panel = page.locator('.ant-dropdown:not(.ant-dropdown-hidden) [role="menu"]')
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('button', { name: TEXT.share })).toHaveAccessibleDescription(TEXT.shareReason)
  await expect(panel.getByRole('button', { name: TEXT.delete })).toHaveAccessibleDescription(TEXT.deleteReason)
})
