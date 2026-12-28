/**
 * A CARD'S FOOTER BUTTON IS NEVER WIDER THAN ITS CARD (Listy card rows, `rowActions`). A long value in the words ("Open billing-reconciliation-...")
 * used to make the button wider than the card and push the "Open ... →" cue to its own line. The words are now cut with an ellipsis (the full words are the
 * button's title), the icon keeps its size, and the cue stays on the footer's line. Read in the real built app at 390 and 1240 px.
 * `E2E_SHOTS=<dir>` saves a picture of each, `E2E_DARK=1` draws it dark. The widget data is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, type Locator, test, type Page } from '@playwright/test'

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

const SHOTS = process.env.E2E_SHOTS ?? ''
const DARK = process.env.E2E_DARK === '1'
test.use({ colorScheme: DARK ? 'dark' : 'light' })

const LONG = 'Open billing-reconciliation-and-settlement-platform-eu-west-production'
const list = (label: string) => ({
  actions: { navigate: [{ id: 'docs', path: '/public/docs', type: 'navigate' }] },
  dataSource: [{ id: 'one', name: 'Alert one' }, { id: 'two', name: 'Alert two' }, { id: 'three', name: 'Alert three' }],
  grid: { column: 3, gutter: 16 },
  itemTemplate: {
    cardCta: 'Open alert',
    navigateTo: '/public/target/{id}',
    primaryText: '{name}',
    rowActions: [{ actionId: 'docs', icon: 'arrow-up-right-from-square', label }],
    rowVariant: 'card',
  },
})
const fixtures: Record<string, unknown> = {
  'cards-long': widget('Listy', 'cards-long', list(LONG)),
  'cards-short': widget('Listy', 'cards-short', list('Open')),
  'page-long': widget('Flex', 'page-long', { allowedResources: ['listies'], items: [{ resourceRefId: 'cards-long' }], vertical: true }, [ref('cards-long', 'listies', 'cards-long')]),
  'page-short': widget('Flex', 'page-short', { allowedResources: ['listies'], items: [{ resourceRefId: 'cards-short' }], vertical: true }, [ref('cards-short', 'listies', 'cards-short')]),
}

const open = async (page: Page, width: number, route: string) => {
  await page.setViewportSize({ height: 900, width })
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
  await expect(page.getByText('Alert one')).toBeVisible()
}
const shot = async (page: Page, name: string, width: number) => {
  if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/${name}-${DARK ? 'dark' : 'light'}-${width}.png` }) }
}
const box = async (target: Locator) => {
  const found = await target.boundingBox()
  if (!found) { throw new Error('no box') }
  return found
}

for (const width of [390, 1240]) {
  test.describe(`a card's footer button at ${width}px`, () => {
    test('a long name keeps the button inside the card, its words cut and complete in the title', async ({ page }) => {
      await open(page, width, '/public/long')
      const card = page.locator('.ant-list-item').first()
      const button = card.getByRole('button').first()
      const cardBox = await box(card)
      const buttonBox = await box(button)
      expect(buttonBox.x).toBeGreaterThanOrEqual(cardBox.x - 1)
      expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1)
      await expect(button).toHaveAttribute('title', LONG)
      const words = button.locator('span:not(.ant-btn-icon)').last()
      expect(await words.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true)
      await shot(page, 'long', width)
    })

    test('the icon keeps its size whatever the words are', async ({ page }) => {
      await open(page, width, '/public/short')
      const short = await box(page.locator('.ant-list-item').first().locator('.ant-btn-icon')
        .first())
      await shot(page, 'short', width)
      await page.unrouteAll()
      await open(page, width, '/public/long')
      const long = await box(page.locator('.ant-list-item').first().locator('.ant-btn-icon')
        .first())
      expect(Math.round(long.width)).toBe(Math.round(short.width))
    })

    test('the "Open alert" cue stays on the footer\'s line, beside the button', async ({ page }) => {
      await open(page, width, '/public/long')
      const card = page.locator('.ant-list-item').first()
      const cue = await box(card.getByText('Open alert'))
      const button = await box(card.getByRole('button').first())
      // Same line when their vertical extents overlap; at 390 the group may wrap, but then the cue must still be inside the card.
      const cardBox = await box(card)
      expect(cue.x + cue.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1)
      if (width >= 1000) { expect(Math.abs((cue.y + cue.height / 2) - (button.y + button.height / 2))).toBeLessThan(button.height) }
    })
  })
}
