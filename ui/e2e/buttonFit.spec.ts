/**
 * A Button is never wider than the room it is in: a long label wraps onto a second line and the button grows in height; a short label
 * draws as it always did. Read in a real browser at 390 and 1240 px, in a page header (a row of flex items), in the actions of an Alert
 * and in a Card. Signed in, everything mocked with `page.route`; nothing leaves the machine.
 * `E2E_SHOTS=<dir>` saves a picture of each, `E2E_UI_LANG=it` draws it in Italian.
 */
import { appendFileSync } from 'node:fs'

import { expect, test, type Locator, type Page } from '@playwright/test'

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

const LONG = LANG === 'it' ? 'Chiedi ad Agentiko di valutare lo stato della piattaforma' : 'Ask Agentiko to assess the state of the platform'
const act = (id: string) => ({ actions: { navigate: [{ id, path: '/', type: 'navigate' }] }, clickActionId: id })
/* eslint-disable sort-keys/sort-keys-fix -- the fixtures are listed by page, not alphabetically */
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  long: widget('Button', 'long', { ...act('long'), label: LONG }),
  'long-agent': widget('Button', 'long-agent', { ...act('long-agent'), intent: 'agentiko', label: LONG }),
  short: widget('Button', 'short', { ...act('short'), label: 'Save' }),
  'short-sm': widget('Button', 'short-sm', { ...act('short-sm'), label: 'Save', size: 'small' }),
  'short-lg': widget('Button', 'short-lg', { ...act('short-lg'), label: 'Save', size: 'large' }),
  alert: widget('Alert', 'alert', { actions: [{ resourceRefId: 'long' }], title: 'The platform needs a look', type: 'warning' }, [ref('long', 'buttons', 'long')]),
  card: widget('Card', 'card', { items: [{ resourceRefId: 'long-agent' }], title: 'A card' }, [ref('long-agent', 'buttons', 'long-agent')]),
  header: widget('Flex', 'header', { allowedResources: ['buttons'], items: [{ resourceRefId: 'long' }, { resourceRefId: 'short' }], justify: 'space-between' }, [ref('long', 'buttons', 'long'), ref('short', 'buttons', 'short')]),
  sizes: widget('Flex', 'sizes', { allowedResources: ['buttons'], items: [{ resourceRefId: 'short-sm' }, { resourceRefId: 'short' }, { resourceRefId: 'short-lg' }], gap: 8 }, [ref('short-sm', 'buttons', 'short-sm'), ref('short', 'buttons', 'short'), ref('short-lg', 'buttons', 'short-lg')]),
  cancel: widget('Button', 'cancel', { ...act('cancel'), label: 'Cancel', type: 'default' }),
  delete: widget('Button', 'delete', { ...act('delete'), label: 'Delete', danger: true }),
  footer: widget('ButtonGroup', 'footer', { alignment: 'end', items: [{ resourceRefId: 'cancel' }, { resourceRefId: 'short' }, { resourceRefId: 'delete' }] }, [ref('cancel', 'buttons', 'cancel'), ref('short', 'buttons', 'short'), ref('delete', 'buttons', 'delete')]),
  grid: widget('Table', 'grid', { columns: [{ title: 'Name', valueKey: 'name' }, { title: 'Action', valueKey: 'act' }], dataSource: [[{ kind: 'jsonSchemaType', stringValue: 'alpha', type: 'string', valueKey: 'name' }, { kind: 'widget', resourceRefId: 'long', valueKey: 'act' }], [{ kind: 'jsonSchemaType', stringValue: 'beta', type: 'string', valueKey: 'name' }, { kind: 'widget', resourceRefId: 'short', valueKey: 'act' }]] }, [ref('long', 'buttons', 'long'), ref('short', 'buttons', 'short')]),
  'page-side': widget('Flex', 'page-side', { allowedResources: ['buttongroups', 'tables'], items: ['footer', 'grid'].map((id) => ({ resourceRefId: id })), vertical: true }, [ref('footer', 'buttongroups', 'footer'), ref('grid', 'tables', 'grid')]),
  'page-all': widget('Flex', 'page-all', { allowedResources: ['flexes', 'alerts', 'cards'], items: ['header', 'alert', 'card', 'sizes'].map((id) => ({ resourceRefId: id })), vertical: true }, [ref('header', 'flexes', 'header'), ref('alert', 'alerts', 'alert'), ref('card', 'cards', 'card'), ref('sizes', 'flexes', 'sizes')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'all', order: 1, path: '/all', resourceRefId: 'all' }, { label: 'side', order: 2, path: '/side', resourceRefId: 'side' }] }, [ref('all', 'flexes', 'page-all'), ref('side', 'flexes', 'page-side')]),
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
const shot = async (page: Page, name: string, width: number) => {
  if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/${name}-${LANG}${DARK ? '-dark' : ''}-${width}.png` }) }
}
const box = async (locator: Locator) => (await locator.boundingBox())!

for (const width of [1240, 390]) {
  test.describe(`${width}px`, () => {
    test('a long label wraps inside its container in a header row, an alert and a card; short labels keep their heights', async ({ page }) => {
      await open(page, width, '/all')
      const long = page.getByRole('button', { name: LONG })
      await expect(long).toHaveCount(3)
      await page.waitForTimeout(800)
      await shot(page, 'button-fit', width)
      const [short, small, large] = await Promise.all([0, 1, 2].map((index) => box(page.getByRole('button', { name: 'Save' }).nth(index))))
      // The numbers go beside the pictures, so a picture is read with them.
      const inAlert = await box(page.locator('.ant-alert').first())
      const inCard = await box(page.locator('.ant-card').first())
      const [inHeader, alertButton, cardButton] = await Promise.all([0, 1, 2].map((index) => box(long.nth(index))))
      if (SHOTS) { appendFileSync(`${SHOTS}/numbers.txt`, `${width}px short=${short.height} sm=${small.height} lg=${large.height} | header ${inHeader.x + inHeader.width}/${width} h=${inHeader.height}; alert ${alertButton.x + alertButton.width}/${inAlert.x + inAlert.width} h=${alertButton.height}; card ${cardButton.x + cardButton.width}/${inCard.x + inCard.width} h=${cardButton.height}\n`) }
      expect(alertButton.x + alertButton.width, 'alert: the button ends inside its container').toBeLessThanOrEqual(inAlert.x + inAlert.width + 0.5)
      expect(cardButton.x + cardButton.width, 'card: the button ends inside its container').toBeLessThanOrEqual(inCard.x + inCard.width + 0.5)
      expect(inHeader.x + inHeader.width, 'header row: the button ends inside the window').toBeLessThanOrEqual(width + 0.5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(0)
      if (width < 576) {
        for (const [index, one] of [inHeader, alertButton, cardButton].entries()) { expect(one.height, `a long label wraps at ${width}px: button ${index}`).toBeGreaterThan(short.height) }
      }
      expect([short.height, small.height, large.height]).toEqual([32, 21, 32])
    })

    test('buttons side by side in a footer keep their width and height; a short one in a table cell stays one line', async ({ page }) => {
      await open(page, width, '/side')
      await expect(page.getByRole('button', { name: 'Delete' })).toBeVisible()
      await page.waitForTimeout(800)
      const [cancel, save, remove] = await Promise.all(['Cancel', 'Save', 'Delete'].map((name) => box(page.getByRole('button', { name }).first())))
      await shot(page, 'button-side', width)
      // Three short labels with room to spare: one line each, the heights they always had, on one row.
      expect([cancel.height, save.height, remove.height], 'footer buttons are one line high').toEqual([32, 32, 32])
      expect(Math.max(cancel.y, save.y, remove.y) - Math.min(cancel.y, save.y, remove.y), 'footer buttons share a row').toBeLessThan(1)
      // A table sizes its columns to their content and scrolls sideways, so the long button is not held inside a cell (it never was); what must
      // hold is that a short button in a cell stays one line and the page itself does not scroll sideways.
      const inTable = await box(page.locator('.ant-table').getByRole('button', { name: 'Save' }))
      expect(inTable.height, 'a short label in a table cell is one line').toBe(32)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(0)
    })
  })
}
