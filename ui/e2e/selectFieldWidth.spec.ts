/**
 * The multiple Select in the built app: a chosen value that is long is written on one line in its pill, the field is wide enough for it and not
 * wider than the row, and with nothing chosen it stays 170px. Pictures go to E2E_SHOTS when it is set (E2E_DARK=1 for the dark theme).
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
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const SHOTS = process.env.E2E_SHOTS
const DARK = process.env.E2E_DARK === '1'

const LONG = 'Senza valore, assegnato a un team'
const LONG_PLACEHOLDER = 'Tutti i responsabili assegnati al team di piattaforma'
const ownerSelect = (name: string, placeholder: string, prefix?: string) => widget('Select', name, {
  label: 'Owner',
  mode: 'multiple',
  name: 'owner',
  options: [{ label: 'Alice', value: 'alice' }, { label: LONG, value: 'none' }],
  placeholder,
  prefix,
  queryParam: 'owner',
})
const pageOf = (slug: string, select: string) => widget('Flex', `page-${slug}`, { allowedResources: ['selects'], items: [{ resourceRefId: select }] }, [ref(select, 'selects', select)])
const fixtures: Record<string, unknown> = {
  'owner-select': ownerSelect('owner-select', 'All owners', 'Responsabile'),
  'owner-select-long': ownerSelect('owner-select-long', LONG_PLACEHOLDER, 'Responsabile'),
  'owner-select-short': ownerSelect('owner-select-short', 'All'),
  'page-select': pageOf('select', 'owner-select'),
  'page-select-long': pageOf('select-long', 'owner-select-long'),
  'page-select-short': pageOf('select-short', 'owner-select-short'),
}

// The page's own language switcher is an antd Select too: the one under test is the combobox named for its label.
const field = (page: Page) => page.locator('.ant-select', { has: page.getByRole('combobox', { name: 'Owner' }) })

const open = async (page: Page, search: string, slug = 'select') => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(`/public/${slug}${search}`)
  await expect(field(page)).toBeVisible()
}

test.use({ colorScheme: DARK ? 'dark' : 'light', viewport: { height: 400, width: 1240 } })

test('with nothing chosen and a short placeholder the field is 170px', async ({ page }) => {
  await open(page, '', 'select-short')
  expect(Math.round((await field(page).boundingBox())?.width ?? 0)).toBe(170)
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/select-none-${DARK ? 'dark' : 'light'}.png` }) }
})

test('a long chosen value is written on one line, in a field wide enough for it', async ({ page }) => {
  await open(page, '?owner=none')
  const pill = page.locator('[class*="ptag"]').first()
  await expect(pill).toContainText(LONG)
  // antd animates the root's width; wait until it has settled on the width it was given.
  await expect.poll(async () => field(page).evaluate((node) => Math.round(node.getBoundingClientRect().width) - parseInt(node.style.width, 10))).toBe(0)
  const box = (await pill.boundingBox())!
  const fieldBox = (await field(page).boundingBox())!
  // One line: no taller than the pill of a short value (a wrapped label doubled it).
  expect(box.height).toBeLessThan(30)
  expect(fieldBox.width).toBeGreaterThan(170)
  // The pill sits inside the field: nothing is cut by the next field.
  expect(box.x + box.width).toBeLessThanOrEqual(fieldBox.x + fieldBox.width)
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/select-long-${DARK ? 'dark' : 'light'}.png` }) }
})

for (const width of [1240, 390]) {
  test.describe(`with nothing chosen, at ${width}px`, () => {
    test.use({ viewport: { height: 400, width } })

    test('a short placeholder is written in full in the 170px field', async ({ page }) => {
      await open(page, '', 'select-short')
      const words = page.locator('[class*="allScope"]').first()
      await expect(words).toHaveText('All')
      expect(await words.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
      expect(Math.round((await field(page).boundingBox())?.width ?? 0)).toBe(170)
      if (SHOTS) { await page.screenshot({ path: `${SHOTS}/select-idle-short-${width}.png` }) }
    })

    test('with a prefix, the prefix and the placeholder are both written in full', async ({ page }) => {
      await open(page, '')
      const words = page.locator('[class*="allScope"]').first()
      await expect(words).toHaveText('All owners')
      await expect.poll(async () => field(page).evaluate((node) => Math.round(node.getBoundingClientRect().width) - parseInt(node.style.width, 10))).toBeLessThanOrEqual(0)
      expect(await words.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
      expect((await field(page).boundingBox())?.width ?? 0).toBeGreaterThan(170)
    })

    test('a long placeholder widens the field, up to the row, and is not cut where the row allows it', async ({ page }) => {
      await open(page, '', 'select-long')
      const words = page.locator('[class*="allScope"]').first()
      await expect(words).toHaveText(LONG_PLACEHOLDER)
      await expect.poll(async () => field(page).evaluate((node) => Math.round(node.getBoundingClientRect().width) - parseInt(node.style.width, 10))).toBeLessThanOrEqual(0)
      const box = (await field(page).boundingBox())!
      expect(box.width).toBeGreaterThan(170)
      // Never beyond the row (the viewport less its margins).
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      // The words fit where the field is not held back by the row: the whole page at 1240.
      if (width === 1240) { expect(await words.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true) }
      if (SHOTS) { await page.screenshot({ path: `${SHOTS}/select-idle-long-${width}.png` }) }
    })
  })
}
