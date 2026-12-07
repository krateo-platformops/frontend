/**
 * A Descriptions item's `lines` and `foldAfter` in the built app: the list folds behind "and N more",
 * opens in place and reads "Show fewer", by pointer and by keyboard, in the light and the dark theme,
 * at a 400px column and at desktop width, in both variants, and the page never scrolls sideways.
 *
 * The widget data is mocked with `page.route`; nothing leaves the machine. Screenshots go to the test's
 * output directory (E2E_OUTPUT), to be looked at against the mockup.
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

const METERS = [
  ['api.requests', 'requests', 'counter'], ['cache.hit.ratio', 'percent', 'gauge'], ['db.connections', 'connections', 'gauge'],
  ['db.storage', 'GiB', 'capacity'], ['egress.bytes', 'GiB', 'counter'], ['gpu.hours', 'h', 'counter'],
  ['ingress.bytes', 'GiB', 'counter'], ['jobs.completed', 'jobs', 'counter'], ['memory.used', 'GiB', 'gauge'],
  ['queue.depth', 'messages', 'gauge'], ['storage.used', 'GiB', 'capacity'], ['users.active', 'users', 'gauge'],
  ['vcpu.used', 'cores', 'gauge'], ['volumes.count', 'volumes', 'capacity'],
]
const lines = [
  ...METERS.map(([name, unit, kind]) => ({ text: `${name} · ${unit} · ${kind}` })),
  { note: 'a long unbroken name wraps inside the line', text: `very.long.meter.name.that.never.ends.${'segment.'.repeat(12)}end · {requests}/s · counter` },
]
const items = [
  { label: 'Version', value: '1.4.2' },
  { label: 'Metering', value: 'Blueprint reports its own usage' },
  { foldAfter: 5, label: 'Usage', lines, note: 'Approving covers the whole list' },
]

const fixtures: Record<string, unknown> = {
  'page-usage': widget('Flex', 'page-usage', { allowedResources: ['descriptions'], gap: 'large', items: [{ resourceRefId: 'usage-default' }, { resourceRefId: 'usage-form' }], vertical: true }, [
    ref('usage-default', 'descriptions', 'usage-default'),
    ref('usage-form', 'descriptions', 'usage-form'),
  ]),
  'usage-default': widget('Descriptions', 'usage-default', { bordered: false, column: 1, items, title: 'Antd variant' }),
  'usage-form': widget('Descriptions', 'usage-form', { items, variant: 'form' }),
}

const open = async (page: Page) => {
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
  await page.goto('/public/usage')
  await expect(page.getByRole('button', { name: 'and 10 more' })).toHaveCount(2)
}

for (const scheme of ['light', 'dark'] as const) {
  for (const [name, viewport] of [['400px', { height: 900, width: 400 }], ['desktop', { height: 900, width: 1280 }]] as const) {
    test.describe(`${scheme} · ${name}`, () => {
      test.use({ colorScheme: scheme, viewport })

      test('folds, opens in place, and folds again, by pointer and by keyboard', async ({ page }, testInfo) => {
        await open(page)
        const toggles = page.getByRole('button', { name: 'and 10 more' })
        const first = toggles.first()

        await expect(page.getByRole('listitem').filter({ hasText: 'gpu.hours' })).toHaveCount(0)
        await expect(first).toHaveAttribute('aria-expanded', 'false')
        await page.screenshot({ fullPage: true, path: testInfo.outputPath(`${scheme}-${name}-collapsed.png`) })

        // Pointer.
        await first.click()
        const fewer = page.getByRole('button', { name: 'Show fewer' })
        await expect(fewer).toHaveCount(1)
        await expect(page.getByRole('listitem').filter({ hasText: 'gpu.hours' })).toHaveCount(1)
        await expect(page.getByRole('listitem').filter({ hasText: '{requests}/s' })).toHaveCount(1)

        // Keyboard: Tab to the other toggle, Space opens it, Enter folds it.
        const second = page.getByRole('button', { name: 'and 10 more' })
        await second.focus()
        await page.keyboard.press('Space')
        await expect(page.getByRole('button', { name: 'Show fewer' })).toHaveCount(2)
        await page.screenshot({ fullPage: true, path: testInfo.outputPath(`${scheme}-${name}-open-focus.png`) })
        await page.keyboard.press('Enter')
        await expect(page.getByRole('button', { name: 'and 10 more' })).toHaveCount(1)

        await fewer.first().click()
        await expect(page.getByRole('button', { name: 'and 10 more' })).toHaveCount(2)
        await expect(page.getByRole('listitem').filter({ hasText: 'gpu.hours' })).toHaveCount(0)
      })

      test('the open list wraps inside the screen: nothing scrolls sideways', async ({ page }, testInfo) => {
        await open(page)
        // Opening one changes its name, so the next closed one is always the first match.
        await page.getByRole('button', { name: 'and 10 more' }).first().click()
        await page.getByRole('button', { name: 'and 10 more' }).first().click()
        const overflow = await page.evaluate(() => {
          const bounds = (element: Element) => element.getBoundingClientRect().right
          const items = [...document.querySelectorAll('ul li')]
          return { clipped: items.filter((item) => bounds(item) > window.innerWidth + 1).length, count: items.length }
        })
        expect(overflow.count).toBe(30)
        expect(overflow.clipped).toBe(0)
        await page.screenshot({ fullPage: true, path: testInfo.outputPath(`${scheme}-${name}-open.png`) })
      })
    })
  }
}

test('the focused toggle has a visible focus ring', async ({ page }) => {
  await page.setViewportSize({ height: 900, width: 1280 })
  await open(page)
  await page.keyboard.press('Tab')
  const toggle = page.getByRole('button', { name: 'and 10 more' }).first()
  await toggle.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(toggle).toBeFocused()
  const outline = await toggle.evaluate((element) => {
    const style = getComputedStyle(element)
    return { style: style.outlineStyle, width: style.outlineWidth }
  })
  expect(outline.style).toBe('solid')
  expect(parseFloat(outline.width)).toBeGreaterThanOrEqual(2)
})
