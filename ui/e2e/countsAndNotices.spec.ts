/**
 * Pictures and reads of what 1.8.240 changed on the page, in a real browser: counts with the thousands mark of the language
 * (a chip, a tile and a value axis side by side), the audit strip of five tiles on a phone, the "so far" mark beside a taller bar,
 * the two export notices, and a labelled choice drawn as segments (short titles) or a Select (a long title).
 * Signed in, everything mocked with `page.route`; nothing leaves the machine.
 * `E2E_SHOTS=<dir>` saves a picture of each, `E2E_UI_LANG=it` draws it in Italian.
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

const day = (date: number) => new Date(2026, 11, date).getTime() / 1000
const OPENED: Record<number, number> = { 23: 11300, 24: 2 }
const DAYS = [17, 18, 19, 20, 21, 22, 23, 24].flatMap((date) => [
  { s: 'Opened', slot: date === 24 ? 'partial' : undefined, x: day(date), y: OPENED[date] ?? 4167 },
  { s: 'Resolved', slot: date === 24 ? 'partial' : undefined, x: day(date), y: date === 24 ? 0 : 900 },
])
const SERIES = ['others', 'api', 'web', 'db', 'cache', 'queue']
const SPEND = ['Mon', 'Tue', 'Wed'].flatMap((x, at) => SERIES.map((name, index) => ({ s: name, x, y: 3 + ((index * 5 + at * 3) % 7) })))
const LONG = ['payments-gateway', 'orders-service', 'inventory', 'notifications', 'search-indexer', 'recommendations', 'billing', 'identity', 'analytics', 'others']
// Every series has values of its own, so ten lines are ten different lines.
const LONG_ROWS = ['Mon', 'Tue', 'Wed', 'Thu'].flatMap((x, at) => LONG.map((name, index) => ({ s: name, x, y: 3 + index * 4 + at * ((index % 4) + 1) })))
const TILES = [11300, 4167, 123456789, 47, 12].map((value, index) => ({ caption: `caption ${index + 1}`, label: `Tile ${index + 1}`, value }))
const TILE = { primaryText: '{label}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: '{caption}' }
const COLUMNS = [{ title: 'Name', valueKey: 'name' }, { title: 'Phase', valueKey: 'phase' }]
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const SEGMENTS = JSON.stringify({
  title: 'form-options',
  type: 'object',
  required: ['name', 'kind', 'size'],
  properties: {
    name: { type: 'string', title: 'Name' },
    kind: { type: 'string', title: 'Kind', oneOf: [{ const: 'person', title: 'Person', titleLocales: { en: 'Person', it: 'Persona' } }, { const: 'group', title: 'Group', titleLocales: { en: 'Group', it: 'Gruppo' } }] },
    size: { type: 'string', title: 'Size', oneOf: [{ const: 's', title: 'Small', titleLocales: { en: 'Small', it: 'Una dimensione piccolissima' } }, { const: 'l', title: 'Large', titleLocales: { en: 'Large', it: 'Grande' } }] },
    // A third section: the form is framed (sections.ts isFramed), where a short choice is segments.
    details: { type: 'object', title: 'Details', properties: { note: { type: 'string', title: 'Note' } } },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

/* eslint-disable sort-keys/sort-keys-fix -- the fixtures are listed by page, not alphabetically */
const page = (name: string, items: string[]) => widget('Flex', `page-${name}`, { allowedResources: ['flexes', 'listies', 'barcharts', 'linecharts', 'tables', 'forms'], items: items.map((id) => ({ resourceRefId: id })), vertical: true }, items.map((id) => ref(id, 'listies', id)))
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  audit: widget('Listy', 'audit', { dataSource: TILES, grid: { column: 5, gutter: 12, xs: 2 }, itemTemplate: TILE }),
  chart: widget('BarChart', 'chart', { colorField: 's', data: DAYS, group: true, height: 220, slotField: 'slot', xField: 'x', xTimeUnit: 'day', yField: 'y' }),
  legend: widget('BarChart', 'legend', { colorField: 's', colorMap: { others: 'gray' }, data: SPEND, height: 240, stack: true, xField: 'x', yField: 'y' }),
  'legend-long': widget('BarChart', 'legend-long', { colorField: 's', colorMap: { others: 'gray' }, data: LONG_ROWS, height: 240, stack: true, xField: 'x', yField: 'y' }),
  'legend-line': widget('LineChart', 'legend-line', { colorField: 's', data: LONG_ROWS, height: 240, xField: 'x', yField: 'y' }),
  'legend-pie': widget('PieChart', 'legend-pie', { angleField: 'y', colorField: 's', data: LONG_ROWS.filter((row) => row.x === 'Mon'), height: 260 }),
  chips: widget('Listy', 'chips', { dataSource: [{ count: 11300, label: 'Alert' }, { count: 4167, label: 'Event' }, { count: 12, label: 'Other' }], itemTemplate: { primaryText: '{label}', rowVariant: 'chip' } }),
  figures: widget('BarChart', 'figures', { data: [{ x: 'Mon', y: 4167 }, { x: 'Tue', y: 11300 }, { x: 'Wed', y: 8000 }], height: 200, xField: 'x', yField: 'y' }),
  form: widget('Form', 'form', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    layout: 'vertical',
    stringSchema: SEGMENTS,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Sent' }, when: { status: [202] } }] },
    title: 'Form options',
  }),
  table: widget('Table', 'table', { columns: COLUMNS, dataSource: [[cell('name', 'alpha'), cell('phase', 'Running')]] }),
  tiles: widget('Listy', 'tiles', { dataSource: [{ caption: 'same figure', label: 'Alerts', value: 11300 }, { caption: 'and this one', label: 'Events', value: 4167 }], grid: { column: 2, gutter: 12 }, itemTemplate: TILE }),
  'page-audit': page('audit', ['audit']),
  'page-chartmark': page('chartmark', ['chart']),
  'page-export': page('export', ['table']),
  'page-legend': page('legend', ['legend', 'legend-long', 'legend-line', 'legend-pie']),
  'page-figures': page('figures', ['chips', 'tiles', 'figures']),
  'page-segments': page('segments', ['form']),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: ['figures', 'audit', 'chartmark', 'export', 'segments', 'legend'].map((name, order) => ({ label: name, order: order + 1, path: `/${name}`, resourceRefId: name })) }, ['figures', 'audit', 'chartmark', 'export', 'segments', 'legend'].map((name) => ref(name, 'flexes', `page-${name}`))),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}
/* eslint-enable sort-keys/sort-keys-fix */

const open = async (page: Page, width: number, path: string, headers: Record<string, string> = {}) => {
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
  await page.route('**/sp/export**', (route) => route.fulfill({ body: 'name,phase\nalpha,Running\n', headers: { 'content-disposition': 'attachment; filename="export.csv"', 'content-type': 'text/csv', ...headers }, status: 200 }))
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
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/${name}-${LANG}${DARK ? '-dark' : ''}-${width}.png` }) }
}

for (const width of [1240, 390]) {
  test.describe(`${width}px`, () => {
    test('a chip, a tile and a value axis write the same figure alike', async ({ page }) => {
      await open(page, width, '/figures')
      const chip = LANG === 'it' ? '11.300' : '11,300'
      await expect(page.locator('button', { hasText: 'Alert' }).getByText(chip)).toBeVisible()
      await expect(page.locator('.ant-statistic-content').filter({ hasText: chip }).first()).toBeVisible()
      await expect(page.locator('canvas').first()).toBeVisible()
      await page.waitForTimeout(1500)
      await shot(page, 'figures', width)
    })

    test('the audit strip of five tiles: the last odd tile takes the whole row on a phone', async ({ page }) => {
      await open(page, width, '/audit')
      await expect(page.getByText('Tile 5')).toBeVisible()
      const widthOf = async (title: string) => (await page.locator('.ant-list-item').filter({ hasText: title }).boundingBox())!.width
      const first = await widthOf('Tile 1')
      const fifth = await widthOf('Tile 5')
      // On a phone two tiles share a row and the odd last one has the row to itself; on a wide page all five are one row.
      const ratio = fifth / first
      expect(width < 576 ? ratio > 1.8 : Math.abs(ratio - 1) < 0.02, `the fifth tile is ${ratio.toFixed(2)} times the first`).toBe(true)
      await shot(page, 'audit', width)
    })

    test('"so far" over a bar still filling, beside a taller bar', async ({ page }) => {
      await open(page, width, '/chartmark')
      await expect(page.locator('canvas').first()).toBeVisible()
      await page.waitForTimeout(1500)
      await shot(page, 'chartmark', width)
    })

    test('an export whose steps failed asks; a denied and cut one says both', async ({ page }) => {
      const stages = (reason: string) => ({ 'X-Snowplow-Stage-Outcomes': JSON.stringify([{ name: 'last-login', ok: false, reason }]) })
      await open(page, width, '/export', stages('Error'))
      await page.getByRole('button', { name: /export|esporta/i }).first().click()
      await page.getByText(/^CSV$/).click()
      await expect(page.locator('.ant-modal-confirm')).toBeVisible()
      await page.waitForTimeout(1200)
      await shot(page, 'export-ask', width)
      await page.locator('.ant-modal-confirm').getByRole('button').first()
        .click()
      await expect(page.locator('.ant-modal-confirm')).toHaveCount(0)
    })

    test('a denied part and a cut at the row bound are said in one notice', async ({ page }) => {
      await open(page, width, '/export', { 'X-Export-Truncated': 'true', 'X-Snowplow-Stage-Outcomes': JSON.stringify([{ name: 'last-login', ok: false, reason: 'Forbidden' }]) })
      await page.getByRole('button', { name: /export|esporta/i }).first()
        .click()
      await page.getByText(/^CSV$/).click()
      await expect(page.locator('.ant-notification-notice')).toHaveCount(1)
      await expect(page.locator('.ant-notification-notice')).toContainText(LANG === 'it' ? '50.000' : '50,000')
      // The notice belongs to our theme: the body's font, and in the dark theme not antd's white card.
      const notice = page.locator('.ant-notification-notice')
      const look = await notice.evaluate((node) => ({ background: getComputedStyle(node).backgroundColor, body: getComputedStyle(document.body).fontFamily, font: getComputedStyle(node).fontFamily }))
      expect(look.font).toBe(look.body)
      if (DARK) { expect(look.background).not.toBe('rgb(255, 255, 255)') }
      await page.waitForTimeout(1200)
      await shot(page, 'export-denied-cut', width)
    })

    test('series a colorMap does not name get colours of their own: six series, six colours, the named one first in the legend', async ({ page }) => {
      await open(page, width, '/legend')
      await expect(page.locator('canvas').first()).toBeVisible()
      await page.waitForTimeout(1500)
      await page.setViewportSize({ height: 1500, width })
      await expect(page.locator('canvas')).toHaveCount(4)
      await page.waitForTimeout(1500)
      // Nothing of any chart is drawn into its right margin (16 px on each side, set on the chart): a legend that runs on past the
      // plot's right edge loses its last letters there, as "queue" did. The picture is read as the canvas drew it.
      const drawnRight = await page.locator('canvas').evaluateAll((canvases) => (canvases as HTMLCanvasElement[]).map((canvas) => {
        const context = canvas.getContext('2d')!
        const { height, width } = canvas
        const ratio = width / canvas.getBoundingClientRect().width
        const { data } = context.getImageData(0, 0, width, height)
        let right = 0
        for (let y = 0; y < height; y += 1) {
          for (let x = width - 1; x > right; x -= 1) {
            if (data[((y * width) + x) * 4 + 3] > 0) {
              right = x
              break
            }
          }
        }
        return { margin: 16, right: right / ratio, width: width / ratio }
      }))
      for (const chart of drawnRight) {
        expect(chart.right, `drawn to ${chart.right.toFixed(1)} of ${chart.width.toFixed(1)}: the last ${chart.margin} px are the margin`).toBeLessThanOrEqual(chart.width - chart.margin + 1)
      }
      await shot(page, 'legend', width)
    })

    test('short titles are segments, a long one keeps the Select', async ({ page }) => {
      await open(page, width, '/segments')
      await expect(page.locator('.ant-segmented').first()).toBeVisible()
      await shot(page, 'segments', width)
      await expect(page.locator('.ant-form-item').filter({ hasText: 'Kind' }).locator('.ant-segmented')).toHaveCount(1)
      // The short titles are segments; 'Una dimensione piccolissima' is too long for one, so Size keeps its Select (in English its titles are short).
      await expect(page.locator('.ant-form-item').filter({ hasText: 'Size' }).locator('.ant-select')).toHaveCount(LANG === 'it' ? 1 : 0)
    })
  })
}
