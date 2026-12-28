/**
 * A figure in a tile never leaves its tile (Listy statistic tiles, FitFigure): its size follows the room down to a level-3 heading, then it wraps at a
 * thousands mark; the figures of one list share one size; the usual ones (up to 1.234.567) keep the theme size at 1240 px. Read in a real browser. Signed in, everything mocked with `page.route`; nothing leaves
 * the machine. `E2E_SHOTS=<dir>` saves a picture of each, `E2E_UI_LANG=it` draws it in Italian.
 */
import { appendFileSync } from 'node:fs'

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

const tiles = (values: number[]) => values.map((value, index) => ({ caption: `caption ${index + 1}`, label: `Tile ${index + 1}`, value }))
const TILE = { primaryText: '{label}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: '{caption}' }
/* eslint-disable sort-keys/sort-keys-fix -- the fixtures are listed by page, not alphabetically */
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  long: widget('Listy', 'long', { dataSource: tiles([47, 4167, 1234567, 123456789, 1234567890]), grid: { column: 5, gutter: 12, xs: 2 }, itemTemplate: TILE }),
  usual: widget('Listy', 'usual', { dataSource: tiles([47, 4167, 1234567]), grid: { column: 3, gutter: 12, xs: 2 }, itemTemplate: TILE }),
  page: widget('Flex', 'page', { allowedResources: ['listies'], items: [{ resourceRefId: 'long' }, { resourceRefId: 'usual' }], vertical: true }, [ref('long', 'listies', 'long'), ref('usual', 'listies', 'usual')]),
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
  test(`a figure never leaves its tile and the figures of a list share one size at ${width}px`, async ({ page }) => {
    await open(page, width, '/page')
    await expect(page.getByText('Tile 5')).toBeVisible()
    await page.waitForTimeout(1000)
    if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/figure-tiles-${LANG}${DARK ? '-dark' : ''}-${width}.png` }) }
    const read = (list: number) => page.locator('.ant-list').nth(list).evaluate((root) => Array.from(root.querySelectorAll<HTMLElement>('[data-figure]')).map((figure) => {
      const tile = figure.closest('.ant-card')!.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(figure)
      const text = range.getBoundingClientRect()
      return { cut: figure.scrollWidth > figure.clientWidth + 1, inside: text.right <= tile.right + 0.5 && text.left >= tile.left - 0.5, size: Number.parseFloat(getComputedStyle(figure).fontSize), text: figure.textContent, theme: Number.parseFloat(getComputedStyle(figure.closest('.ant-statistic-content')!).fontSize), want: figure.dataset.want, wrapped: figure.hasAttribute('data-wrap') }
    }))
    const long = await read(0)
    const usual = await read(1)
    const h3 = await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.fontSize = 'var(--krateo-text-h3)'
      document.body.appendChild(probe)
      const size = Number.parseFloat(getComputedStyle(probe).fontSize)
      probe.remove()
      return size
    })
    if (SHOTS) { appendFileSync(`${SHOTS}/figure-numbers.txt`, `${width}px h3=${h3} long=${JSON.stringify(long)} usual=${JSON.stringify(usual)}\n`) }
    for (const one of long) {
      expect(one.cut, `${one.text} is not cut`).toBe(false)
      expect(one.inside, `${one.text} stays inside its tile`).toBe(true)
      expect(one.size, `${one.text} is not smaller than a level-3 heading`).toBeGreaterThanOrEqual(h3 - 0.5)
    }
    expect(new Set(long.map((one) => one.size)).size, 'the figures of one list share one size').toBe(1)
    // The usual figures (up to 1.234.567) are drawn as the theme draws them, at 1240 px.
    if (width > 576) {
      for (const one of usual) {
        expect(one.size, `${one.text} keeps the theme size`).toBeCloseTo(one.theme, 1)
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(0)
  })
}
