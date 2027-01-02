/**
 * A SAVED PLATFORM THEME REACHES THE PAGE IN FULL, NOT ONLY ITS PRIMARY.
 *
 * Settings > Platform saves a Theme (page background, card background, border, text, font size, font family, primary). The Theme widget put
 * every value on `:root` as a CSS variable but handed only the primary to antd, so the antd components kept the defaults: the page and the
 * cards stayed the default colours, the text too, the font size and the family. This reads the COMPUTED styles in a real browser, light and
 * dark (`E2E_DARK=1`), against the values saved: the page, a card and its border, primary and secondary text, the table header and its rules,
 * an input and its placeholder, the font size and the family. With no Theme saved the same page shows the defaults it always showed.
 * Signed in, everything mocked with `page.route`; nothing leaves the machine. `E2E_SHOTS=<dir>` saves a picture of each.
 */
import { appendFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'
const SHOTS = process.env.E2E_SHOTS ?? ''
const DARK = process.env.E2E_DARK === '1'

test.use({ colorScheme: DARK ? 'dark' : 'light' })

/** The values saved: each mode's own, none of them a default, none close to one. */
const SAVED = DARK
  ? { colorBgContainer: '#16202a', colorBgLayout: '#0f161d', colorBorder: '#34444f', colorPrimary: '#3db8a8', colorText: '#e8eef2', fontFamily: '"Helvetica Neue", Arial, sans-serif', fontSize: 14 }
  : { colorBgContainer: '#fbfdfc', colorBgLayout: '#e4eeea', colorBorder: '#a9c4ba', colorPrimary: '#0c7a6a', colorText: '#1d2b27', fontFamily: '"Helvetica Neue", Arial, sans-serif', fontSize: 14 }
/** What the portal draws on a card with no Theme saved (tokens.ts: the palette's `panelbg`). */
const STOCK = { card: DARK ? '#120e1a' : '#ffffff' }

const rgb = (hex: string): number[] => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
const channels = (css: string): number[] => (css.match(/[\d.]+/g) ?? []).map(Number)
/** A computed colour is the colour saved: `rgb(r, g, b)` with the same channels, opaque. */
const isColour = (css: string, hex: string) => {
  const [red, green, blue, alpha = 1] = channels(css)
  return JSON.stringify([red, green, blue]) === JSON.stringify(rgb(hex)) && alpha === 1
}
const luminance = (rgbChannels: number[]) => {
  const [red, green, blue] = rgbChannels.map((channel) => {
    const unit = channel / 255
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}
/** WCAG ratio of `foreground` (may be translucent) drawn over the opaque `ground`. Reported, never asserted: a pair under 4.5 is listed for a person to judge. */
const ratio = (foreground: string, ground: string): number => {
  const [red, green, blue, alpha = 1] = channels(foreground)
  const under = channels(ground)
  const top = [red, green, blue].map((channel, index) => channel * alpha + under[index] * (1 - alpha))
  const [high, low] = [luminance(top), luminance(under)].sort((first, second) => second - first)
  return Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100
}

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'

const fixtures = (saved: boolean): Record<string, unknown> => ({
  'app-shell': widget('Layout', 'app-shell', { effects: saved ? ['theme'] : [], hasSider: true, sider: { resourceRefId: 'sider' } },
    [ref('sider', 'flexes', 'sider-content'), ...(saved ? [ref('theme', 'themes', 'theme')] : [])]),
  card: widget('Card', 'card', { items: [{ resourceRefId: 'primary' }, { resourceRefId: 'secondary' }], title: 'A card' }, [ref('primary', 'paragraphs', 'primary'), ref('secondary', 'paragraphs', 'secondary')]),
  grid: widget('Table', 'grid', { columns: [{ title: 'Name', valueKey: 'name' }, { title: 'Kind', valueKey: 'kind' }],
    dataSource: [
      [{ kind: 'jsonSchemaType', stringValue: 'alpha', type: 'string', valueKey: 'name' }, { kind: 'jsonSchemaType', stringValue: 'one', type: 'string', valueKey: 'kind' }],
      [{ kind: 'jsonSchemaType', stringValue: 'beta', type: 'string', valueKey: 'name' }, { kind: 'jsonSchemaType', stringValue: 'two', type: 'string', valueKey: 'kind' }]] }),
  input: widget('Input', 'input', { label: 'Name', name: 'name', placeholder: 'type a name' }),
  page: widget('Flex', 'page', { allowedResources: ['cards', 'tables', 'inputs'], items: ['card', 'grid', 'input'].map((id) => ({ resourceRefId: id })), vertical: true },
    [ref('card', 'cards', 'card'), ref('grid', 'tables', 'grid'), ref('input', 'inputs', 'input')]),
  primary: widget('Paragraph', 'primary', { text: 'Primary text of the card' }),
  secondary: widget('Paragraph', 'secondary', { text: 'Secondary text of the card', type: 'secondary' }),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'page', order: 1, path: '/page', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  theme: widget('Theme', 'theme', { token: SAVED }),
})

const open = async (page: Page, width: number, saved: boolean) => {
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
  const all = fixtures(saved)
  await page.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: 'en', state: 'ready' } }), contentType: 'application/json' })
    }
    const body = all[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/page')
  await expect(page.locator('.ant-card').first()).toBeVisible()
  await expect(page.locator('.ant-table-thead th').first()).toBeVisible()
  await page.waitForTimeout(800)
}

const style = (page: Page, selector: string, property: string, pseudo?: string) => page.evaluate(([sel, prop, ps]) => {
  const element = document.querySelector(sel)!
  return (getComputedStyle(element, (ps) || null) as unknown as Record<string, string>)[prop]
}, [selector, property, pseudo ?? ''])

const shot = async (page: Page, name: string, width: number) => {
  if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/${name}${DARK ? '-dark' : '-light'}-${width}.png` }) }
}

for (const width of [1240, 390]) {
  test.describe(`${width}px`, () => {
    test('every saved value is on the page: page, card, border, text, secondary text, table, input, size and family', async ({ page }) => {
      await open(page, width, true)
      await shot(page, 'saved', width)
      // The page: every antd Layout that paints a background paints the saved page colour.
      const layouts = await page.evaluate(() => [...document.querySelectorAll('.ant-layout')].map((element) => getComputedStyle(element).backgroundColor))
      expect(layouts.length).toBeGreaterThan(0)
      layouts.forEach((colour, index) => { expect.soft(isColour(colour, SAVED.colorBgLayout), `page: .ant-layout #${index} is ${colour}`).toBe(true) })
      // The card, and its hairline.
      const card = await style(page, '.ant-card', 'backgroundColor')
      const cardBorder = await style(page, '.ant-card', 'borderTopColor')
      expect.soft(isColour(card, SAVED.colorBgContainer), `card background is ${card}`).toBe(true)
      expect.soft(isColour(cardBorder, SAVED.colorBorder), `card border is ${cardBorder}`).toBe(true)
      // The text, and the size and the family it is drawn in.
      const text = await style(page, '.ant-card .ant-typography', 'color')
      expect.soft(isColour(text, SAVED.colorText), `text is ${text}`).toBe(true)
      expect.soft(await style(page, '.ant-card .ant-typography', 'fontSize'), 'font size').toBe(`${SAVED.fontSize}px`)
      expect.soft(await style(page, '.ant-card .ant-typography', 'fontFamily'), 'font family').toContain('Helvetica Neue')
      // Secondary text is derived from the saved text over the saved card: readable (4.5:1 or better, unless the saved text itself is under it) and never stronger than the text.
      const secondary = await style(page, '.ant-card .ant-typography-secondary', 'color')
      expect.soft(ratio(secondary, card), `secondary text ${secondary} on the card`).toBeGreaterThanOrEqual(Math.min(4.5, ratio(text, card)))
      expect.soft(ratio(secondary, card), 'secondary text is not stronger than the text').toBeLessThanOrEqual(ratio(text, card))
      // The table: its rules take the saved border; its header is not the default grey tint that was laid on the default card.
      const tableRule = await style(page, '.ant-table-thead th', 'borderBottomColor')
      const header = await style(page, '.ant-table-thead th', 'backgroundColor')
      const headerText = await style(page, '.ant-table-thead th', 'color')
      expect.soft(isColour(tableRule, SAVED.colorBorder), `table rule is ${tableRule}`).toBe(true)
      expect.soft(header, 'table header is not the default tint').not.toBe(DARK ? 'rgb(28, 22, 38)' : 'rgb(241, 239, 247)')
      expect.soft(headerText, 'table header text is not the default grey').not.toBe(DARK ? 'rgb(163, 157, 181)' : 'rgb(94, 88, 115)')
      // The input: its ground is the saved card, its edge is derived to stand off it at 3:1 (WCAG 1.4.11), its placeholder derives from the saved text.
      const input = await style(page, '.ant-input', 'backgroundColor')
      const inputBorder = await style(page, '.ant-input', 'borderTopColor')
      const inputText = await style(page, '.ant-input', 'color')
      const placeholder = await style(page, '.ant-input', 'color', '::placeholder')
      expect.soft(isColour(input, SAVED.colorBgContainer), `input background is ${input}`).toBe(true)
      expect.soft(ratio(inputBorder, input), `input border ${inputBorder} on the input`).toBeGreaterThanOrEqual(3)
      expect.soft(ratio(placeholder, input), `placeholder ${placeholder} on the input`).toBeGreaterThanOrEqual(Math.min(4.5, ratio(text, card)))
      expect.soft(ratio(placeholder, input), 'the placeholder is not stronger than the text').toBeLessThanOrEqual(ratio(text, card))
      if (SHOTS) {
        const pairs = {
          'header text on header': ratio(headerText, header.startsWith('rgba(0, 0, 0, 0)') ? card : header),
          'input text on input': ratio(inputText, input),
          'placeholder on input': ratio(placeholder, input),
          'secondary text on card': ratio(secondary, card),
          'text on card': ratio(text, card),
          'text on page': ratio(text, layouts[0]),
        }
        const seen = { card, cardBorder, header, headerText, input, inputBorder, layouts, placeholder, secondary, tableRule, text }
        appendFileSync(`${SHOTS}/numbers.txt`, `${DARK ? 'dark' : 'light'} ${width}px ${JSON.stringify(seen)}\ncontrast ${JSON.stringify(pairs)}\n`)
      }
    })

    test('with no theme saved the page is the portal default', async ({ page }) => {
      await open(page, width, false)
      await shot(page, 'default', width)
      const layouts = await page.evaluate(() => [...document.querySelectorAll('.ant-layout')].map((element) => getComputedStyle(element).backgroundColor))
      layouts.forEach((colour) => { expect(isColour(colour, SAVED.colorBgLayout), `page ${colour} is not the saved colour`).toBe(false) })
      expect(isColour(await style(page, '.ant-card', 'backgroundColor'), STOCK.card)).toBe(true)
      expect(isColour(await style(page, '.ant-card', 'borderTopColor'), SAVED.colorBorder)).toBe(false)
      expect(await style(page, '.ant-card .ant-typography', 'fontFamily')).toMatch(/^Inter/)
    })
  })
}
