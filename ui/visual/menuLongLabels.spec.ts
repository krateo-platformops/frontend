/**
 * A LONG SIDEBAR LABEL IS SHOWN WHOLE.
 *
 * The rail is 236px wide; a label such as "Revisione della piattaforma" in Italian used to be cut to an ellipsis ("Revisione della piattaform…").
 * The label now wraps onto a second line (and breaks inside a word wider than the rail), without shortening a word, and a short label keeps
 * the row's usual 36px. Measured in Chromium: jsdom has no layout. With SHOTS_DIR set, the rail is written as a picture.
 */
import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS_DIR
const NAV = [
  { icon: 'fa-gauge', label: 'Dashboard', order: 1, path: '/dashboard' },
  { group: 'Piattaforma', icon: 'fa-clipboard-check', label: 'Revisione della piattaforma', order: 10, path: '/platform-review' },
  { group: 'Piattaforma', icon: 'fa-key', label: 'Richieste di accesso alle risorse del cluster', order: 11, path: '/access-requests' },
  { group: 'Piattaforma', icon: 'fa-tags', label: 'Governance dei tag, dei costi e delle risorse non etichettate', order: 12, path: '/tag-governance' },
  { group: 'Piattaforma', icon: 'fa-gear', label: 'Impostazioni', order: 13, path: '/settings' },
]

const open = async (page: Page, mode: 'dark' | 'light', width = 1240, nav = NAV) => {
  await page.setViewportSize({ height: 600, width })
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const widgetData = name === 'nav' ? { allowedResources: ['flexes'], items: nav, mode: 'inline' } : { text: 'Revisione della piattaforma' }
    const kind = name === 'nav' ? 'Menu' : 'Paragraph'
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind, metadata: { name, namespace: 'krateo-system', uid: name }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.goto(`/visual/index.html?fixture=app-shell&mode=${mode}`)
  // Below the md breakpoint the menu lives in a drawer and is not drawn until the button opens it.
  if (width >= 768) { await expect(page.getByRole('menuitem')).toHaveCount(nav.length) }
  await page.evaluate(() => document.fonts.ready)
  // Not `animation.finished`: antd cancels an animation it replaces, and that promise then rejects.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'))
}

for (const mode of ['light', 'dark'] as const) {
  test(`every label is drawn whole in the 236px rail, none cut to an ellipsis · ${mode}`, async ({ page }) => {
    await open(page, mode)
    if (SHOTS) { await page.locator('.ant-layout-sider').screenshot({ path: `${SHOTS}/menu-long-labels-${mode}.png` }) }
    const rows = await page.getByRole('menuitem').evaluateAll((elements) => elements.map((element) => {
      const content = element.querySelector<HTMLElement>('.ant-menu-title-content')
      return { cut: !!content && content.scrollWidth > content.clientWidth, height: element.getBoundingClientRect().height, label: content?.innerText ?? '' }
    }))
    expect(rows.map(({ label }) => label)).toEqual(NAV.map(({ label }) => label))
    expect(rows.filter(({ cut }) => cut), 'labels cut by the rail').toEqual([])
    const [dashboard, review] = rows
    expect(dashboard.height, 'a short label keeps the usual row').toBeGreaterThanOrEqual(36)
    expect(dashboard.height).toBeLessThan(40)
    expect(review.height, 'a long label wraps to a taller row').toBeGreaterThan(dashboard.height)
  })
}

const BADGED = NAV.map((entry) => (entry.order === 10 ? { ...entry, badge: 12 } : entry))

test('a count badge beside a two-line name stays inside its row, and the name is whole', async ({ page }) => {
  await open(page, 'dark', 1240, BADGED)
  if (SHOTS) { await page.locator('.ant-layout-sider').screenshot({ path: `${SHOTS}/menu-long-labels-badge.png` }) }
  const seen = await page.getByRole('menuitem').nth(1).evaluate((row) => {
    const rowBox = row.getBoundingClientRect()
    // A row holds two badges: the one on the icon (drawn only in the collapsed rail, zero-sized here) and the one at the row's trailing edge.
    const badge = [...row.querySelectorAll('.ant-badge')].map((node) => node.getBoundingClientRect()).find((box) => box.width > 0)
    const content = row.querySelector<HTMLElement>('.ant-menu-title-content')
    const edges = badge ? { badgeBottom: badge.bottom, badgeRight: badge.right, badgeTop: badge.top, rowBottom: rowBox.bottom, rowRight: rowBox.right, rowTop: rowBox.top } : undefined

    return { badgeInside: !!badge && badge.top >= rowBox.top && badge.bottom <= rowBox.bottom && badge.right <= rowBox.right, cut: !!content && content.scrollWidth > content.clientWidth, edges, found: !!badge, rows: Math.round(rowBox.height) }
  })
  expect(seen.found, 'the badge is drawn').toBe(true)
  expect(seen.badgeInside, `the badge sits inside the row: ${JSON.stringify(seen.edges)}`).toBe(true)
  expect(seen.cut, 'the name is not cut').toBe(false)
  expect(seen.rows, 'the row grew for the second line').toBeGreaterThan(40)
})

test('the collapsed icon rail (900px) keeps every row one icon high however long the label', async ({ page }) => {
  await open(page, 'dark', 900)
  if (SHOTS) { await page.locator('.ant-layout-sider').screenshot({ path: `${SHOTS}/menu-long-labels-collapsed.png` }) }
  const heights = await page.getByRole('menuitem').evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)))
  expect(new Set(heights).size, `row heights in the collapsed rail: ${heights.join(', ')}`).toBe(1)
})

test('the menu in the drawer at 390px shows every label whole', async ({ page }) => {
  await open(page, 'dark', 390, NAV)
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/menu-long-labels-390-closed.png` }) }
  await page.getByRole('button', { name: /menu/i }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running'))
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/menu-long-labels-390-drawer.png` }) }
  const cut = await page.getByRole('dialog').getByRole('menuitem').evaluateAll((rows) => rows.filter((row) => {
    const content = row.querySelector<HTMLElement>('.ant-menu-title-content')
    return !!content && content.scrollWidth > content.clientWidth
  }).length)
  expect(cut, 'labels cut in the drawer').toBe(0)
})
