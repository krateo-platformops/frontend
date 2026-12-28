/**
 * A card's status line (Listy `statusNote`): drawn between the description and the note, wraps at 390 px (no clamp, no sideways scroll), and a
 * card without one keeps its height. Read in a real browser at 390 and 1240 px. Signed in, everything mocked with `page.route`; nothing leaves
 * the machine. `E2E_SHOTS=<dir>` saves a picture of each, `E2E_UI_LANG=it` draws it in Italian.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'
const SHOTS = process.env.E2E_SHOTS ?? ''
const LANG = process.env.E2E_UI_LANG ?? 'en'
const DARK = process.env.E2E_DARK === '1'

test.use({ colorScheme: DARK ? 'dark' : 'light' })

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'

const STATUS = LANG === 'it' ? 'Allarme rientrato a OK 5 ore fa, in attesa di una persona che lo chiuda e ne annoti la causa' : 'Alert back to OK 5 hours ago, waiting for a person to close it and note the cause'
const dataSource = [
  { cause: 'The checkout service restarted twice.', name: 'With a status line', note: 'Affected: fireworksapps/fw-prod', status: STATUS },
  { cause: 'The checkout service restarted twice.', name: 'Without one', note: 'Affected: fireworksapps/fw-prod', status: '' },
]
/* eslint-disable sort-keys/sort-keys-fix -- the fixtures are listed by page, not alphabetically */
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  cards: widget('Listy', 'cards', { dataSource, itemTemplate: { description: '{cause}', descriptionNote: '{note}', primaryText: '{name}', rowVariant: 'card', statusNote: '{status}' } }),
  page: widget('Flex', 'page', { allowedResources: ['listies'], items: [{ resourceRefId: 'cards' }], vertical: true }, [ref('cards', 'listies', 'cards')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'page', order: 1, path: '/page', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page')]),
}
/* eslint-enable sort-keys/sort-keys-fix */

const open = async (page: Page, width: number, path: string) => {
  await page.setViewportSize({ height: 900, width })
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: LANG, state: 'ready' } }), contentType: 'application/json' })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(path)
}

for (const width of [1240, 390]) {
  test(`a card status line sits between the cause and the note, wraps, and costs a card without one nothing at ${width}px`, async ({ page }) => {
    await open(page, width, '/page')
    const line = page.getByText(STATUS)
    await expect(line).toBeVisible()
    await page.waitForTimeout(800)
    if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/status-note-${LANG}${DARK ? '-dark' : ''}-${width}.png` }) }
    const cards = page.locator('.ant-card')
    const first = cards.first()
    const [cause, status, note] = await Promise.all([first.getByText('The checkout service restarted twice.'), line, first.getByText('Affected: fireworksapps/fw-prod')].map(async (one) => (await one.boundingBox())!))
    expect(cause.y + cause.height, 'the status line is under the cause').toBeLessThanOrEqual(status.y + 0.5)
    expect(status.y + status.height, 'the note is under the status line').toBeLessThanOrEqual(note.y + 0.5)
    expect(status.x + status.width, 'the line ends inside its card').toBeLessThanOrEqual(((await first.boundingBox())!).x + ((await first.boundingBox())!).width + 0.5)
    // Not clamped: at 390 px the sentence needs more than one line and all of it is drawn.
    if (width < 576) { expect(status.height, 'the line wraps and is not cut').toBeGreaterThan(20) }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(0)
    // The card without a status line has no empty gap: it is shorter than the one with it.
    const [withLine, without] = await Promise.all([cards.nth(0), cards.nth(1)].map(async (one) => (await one.boundingBox())!.height))
    expect(without, 'a card without a status line is shorter').toBeLessThan(withLine)
  })
}
