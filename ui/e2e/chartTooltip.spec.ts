/**
 * A chart's tooltip, hovered at the right-most point of a chart in a narrow card, is drawn whole:
 * it is not cut off at the card's border.
 *
 * G2 mounts the tooltip as a child of the chart's own box, so anything that clips that box (a
 * card, a scroll container) clips the tooltip with it. This loads the built app in Chromium,
 * hovers as a person would and asks the browser what is at the tooltip's corners
 * (`elementFromPoint`), which sees a clipped corner as whatever lies under it.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 */
import { expect, type Locator, test, type Page } from '@playwright/test'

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

const DATA = Array.from({ length: 12 }, (_, index) => ({ calls: 1000 + index * 37, p95: 300 + ((index * 53) % 180), slot: `10:${String(index * 5).padStart(2, '0')}` }))
const LINE = { data: DATA, height: 140, point: true, tooltipFields: [{ field: 'calls', label: 'calls' }, { field: 'slot', label: 'p95 in' }, { field: 'calls', label: 'calls, all routes' }], xField: 'slot', yField: 'p95' }
const BAR = { data: DATA, height: 220, tooltipFields: [{ field: 'calls', label: 'calls' }, { field: 'slot', label: 'p95 in' }, { field: 'calls', label: 'calls, all routes' }], xField: 'slot', yField: 'p95' }
// The legend on the left puts the donut at the card's right edge.
const PIE = { angleField: 'p95', colorField: 'slot', data: DATA.map((row) => ({ ...row, slot: `eu-west-1 payments ${row.slot}` })), height: 220, legendPosition: 'left' }

const fixtures: Record<string, unknown> = {
  charts: widget('Flex', 'charts', { allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'card-line' }, { resourceRefId: 'card-bar' }, { resourceRefId: 'card-pie' }], vertical: true }, [
    ref('card-line', 'cards', 'card-line'),
    ref('card-bar', 'cards', 'card-bar'),
    ref('card-pie', 'cards', 'card-pie'),
  ]),
  'page-chart': widget('Tabs', 'page-chart', { allowedResources: ['flexes'], items: [{ label: 'SLO', resourceRefId: 'charts' }] }, [ref('charts', 'flexes', 'charts')]),
}
for (const [name, kind, resource, data] of [['line', 'LineChart', 'linecharts', LINE], ['bar', 'BarChart', 'barcharts', BAR], ['pie', 'PieChart', 'piecharts', PIE]] as const) {
  fixtures[`card-${name}`] = widget('Card', `card-${name}`, { allowedResources: [resource], items: [{ resourceRefId: `chart-${name}` }], title: `API ${name}`, variant: 'outlined' }, [ref(`chart-${name}`, resource, `chart-${name}`)])
  fixtures[`chart-${name}`] = widget(kind, `chart-${name}`, data)
}

/**
 * Resolves when the element has come to rest: every animation and transition on it has finished and its box is the
 * same on two frames in a row. G2 slides its tooltip to its place, so a read before then sees it on its way.
 */
const settled = (element: Locator, timeout?: number) => element.evaluate(async (node) => {
  await Promise.all(node.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)))
  let last = ''
  for (;;) {
    const now = JSON.stringify(node.getBoundingClientRect())
    if (now === last) { return }
    last = now
    // eslint-disable-next-line no-await-in-loop -- one frame per look
    await new Promise((resolve) => { requestAnimationFrame(resolve) })
  }
}, undefined, timeout === undefined ? undefined : { timeout })

/**
 * Resolves when a canvas holds a picture and the same picture on two frames in a row: a chart that has been
 * resized clears its canvas and draws again, so this is the redraw being done (the redraw also replaces the tooltip).
 */
const drawn = (canvas: Locator) => canvas.evaluate(async (node: HTMLCanvasElement) => {
  let last = ''
  for (;;) {
    const now = node.toDataURL()
    const blank = !node.getContext('2d')?.getImageData(0, 0, node.width, node.height).data.some((value) => value !== 0)
    if (!blank && now === last) { return }
    last = now
    // eslint-disable-next-line no-await-in-loop -- one frame per look
    await new Promise((resolve) => { requestAnimationFrame(resolve) })
  }
})

const open = async (page: Page) => {
  const snowplow = 'http://localhost:4174/sp'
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
  await page.goto('/public/chart')
  await expect(page.locator('canvas').first()).toBeVisible()
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme, viewport: { height: 900, width: 460 } })

    // Only the line chart's tooltip is cut (it is taller than its 140px chart), so only LineChart mounts it on body. Bar and pie are
    // checked as well: with G2's own tooltip they came out whole in this fixture, and this keeps it so.
    for (const name of ['line', 'bar', 'pie'] as const) {
      test(`${name} chart: the tooltip at the right-most mark is whole`, async ({ page }, info) => {
        await open(page)
        const card = page.locator('.ant-card').filter({ hasText: `API ${name}` })
        const canvas = card.locator('canvas').first()
        await canvas.scrollIntoViewIfNeeded()
        await expect.poll(async () => (await canvas.boundingBox())?.width ?? 0).toBeGreaterThan(100)
        const box = (await canvas.boundingBox())!
        // The right-most mark: the last point of a line, the last bar, the last slice's edge.
        const x = box.x + box.width - (name === 'bar' ? 20 : 40)
        const y = box.y + box.height / 2
        if (name === 'pie') {
          // With the legend on the left the donut sits at the right edge: sweep in from the right to its right-most slice and rest there.
          for (const along of [0.95, 0.9, 0.85, 0.82, 0.8, 0.78]) {
            // eslint-disable-next-line no-await-in-loop -- the pointer moves one step at a time, as a hand does
            await page.mouse.move(box.x + box.width * along, y)
            // eslint-disable-next-line no-await-in-loop -- G2 throttles the tooltip: give each step its turn
            await page.waitForTimeout(80)
          }
        } else {
          // One jump from outside the chart, as a quick pointer arrives: the tooltip is drawn for the first time.
          await page.mouse.move(box.x + box.width / 2, box.y - 40)
          await page.mouse.move(x, y, { steps: 8 })
        }
        const tooltip = page.locator('.g2-tooltip').first()
        // G2 slides the tooltip to its place (a CSS transition): measure it where it comes to rest.
        await expect(tooltip).toBeVisible()
        await settled(tooltip)
        await page.screenshot({ path: info.outputPath(`${name}-${colorScheme}.png`) })
        // What clips the tooltip: every ancestor that clips its overflow, whose box leaves a part of the
        // tooltip outside. (elementFromPoint cannot ask this: G2's tooltip has pointer-events: none.)
        const probe = await tooltip.evaluate((element) => {
          // G2's tooltip ignores the pointer, so a hit test would see through it: let it be hit, to ask what is on top at its corners.
          (element as HTMLElement).style.pointerEvents = 'auto'
          const rect = element.getBoundingClientRect()
          const clippedBy: string[] = []
          for (let node = element.parentElement; node; node = node.parentElement) {
            const style = getComputedStyle(node)
            if (style.overflowX === 'visible' && style.overflowY === 'visible') { continue }
            const box = node.getBoundingClientRect()
            if (rect.left < box.left - 0.5 || rect.right > box.right + 0.5 || rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5) {
              clippedBy.push(`${node.tagName.toLowerCase()}.${String(node.className).split(' ').join('.')}`)
            }
          }
          const onTop = [[rect.left + 2, rect.top + 2], [rect.right - 2, rect.top + 2], [rect.left + 2, rect.bottom - 2], [rect.right - 2, rect.bottom - 2]].map(([px, py]) => {
            const hit = document.elementFromPoint(px, py)
            return !!hit && element.contains(hit)
          })
          // What lies at each corner, so a failure names it.
          const hits = [[rect.left + 2, rect.top + 2], [rect.right - 2, rect.top + 2], [rect.left + 2, rect.bottom - 2], [rect.right - 2, rect.bottom - 2]].map(([px, py]) => {
            const hit = document.elementFromPoint(px, py)
            return `${px.toFixed(0)},${py.toFixed(0)} ${hit ? `${hit.tagName.toLowerCase()}.${String(hit.className)}` : 'nothing'}`
          })
          return { clippedBy, hits, inside: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight, onTop, rect: JSON.stringify(rect.toJSON()) }
        })
        expect(probe.inside, `the tooltip is inside the viewport: ${probe.rect}`).toBe(true)
        expect(probe.onTop, `the tooltip is on top at each corner; hit: ${probe.hits.join(' | ')}; tooltip ${probe.rect}`).toEqual([true, true, true, true])
        expect(probe.clippedBy, 'no ancestor clips the tooltip').toEqual([])
        // The tooltip lives on `body`, outside the chart: leaving the page (a client-side route change) must take it away with the chart.
        await page.evaluate(() => {
          window.history.pushState({}, '', '/public/elsewhere')
          window.dispatchEvent(new PopStateEvent('popstate'))
        })
        await expect(page.locator('canvas')).toHaveCount(0)
        await expect(page.locator('body > .g2-tooltip'), 'no tooltip is left on body after the chart is gone').toHaveCount(0)
      })
    }
  })
}

/**
 * Hovers the right-most point of a chart, as a quick pointer arrives, and says where the tooltip came to rest, in the viewport.
 * The arrival and the reading are ONE step that may be repeated: a chart that redraws (G2 re-fits after a resize, and a redraw takes
 * the tooltip away) between the pointer's arrival and the reading only leads to a new arrival. What the step reads is returned as it
 * is, once: a tooltip that is there and cut off is a result, not a reason to try again.
 */
const hoverRightMost = async (page: Page, name: string) => {
  const canvas = page.locator('.ant-card').filter({ hasText: `API ${name}` }).locator('canvas')
    .first()
  const reading: { value?: { inside: boolean; rect: string } } = {}
  await expect(async () => {
    const box = (await canvas.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, Math.max(2, box.y - 40))
    await page.mouse.move(box.x + box.width - 40, box.y + box.height / 2, { steps: 8 })
    const tooltip = page.locator('.g2-tooltip').first()
    await expect(tooltip).toBeVisible({ timeout: 2000 })
    await settled(tooltip, 2000)
    reading.value = await tooltip.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      return { inside: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight, rect: JSON.stringify(rect.toJSON()) }
    }, undefined, { timeout: 2000 })
  }).toPass({ timeout: 20_000 })
  return reading.value!
}

test.describe('after the page scrolls and the window resizes', () => {
  test.use({ viewport: { height: 900, width: 460 } })

  test('line chart: the next tooltip at the right-most mark is still whole', async ({ page }) => {
    await open(page)
    await page.locator('.ant-card').filter({ hasText: 'API line' }).locator('canvas')
      .first()
      .scrollIntoViewIfNeeded()
    const first = await hoverRightMost(page, 'line')
    expect(first.inside, `the first tooltip is inside the viewport: ${first.rect}`).toBe(true)
    // The first tooltip is on screen; now the page's scroller moves and the window narrows, then the pointer comes in again.
    await page.mouse.move(2, 2)
    await page.evaluate(() => {
      for (let node = document.querySelector('canvas')?.parentElement; node; node = node.parentElement) {
        if (node.scrollHeight > node.clientHeight && getComputedStyle(node).overflowY !== 'visible') {
          node.scrollTop += 40
          return
        }
      }
    })
    await page.setViewportSize({ height: 900, width: 400 })
    await expect.poll(async () => (await page.locator('canvas').first().boundingBox())?.width ?? 0).toBeLessThan(380)
    // The chart redraws at its new width (G2 re-fits on the window's resize, and a redraw replaces its tooltip): the pointer
    // comes in once the chart has drawn at that width and its picture has stopped changing.
    await drawn(page.locator('canvas').first())
    const again = await hoverRightMost(page, 'line')
    expect(again.inside, `the tooltip after a scroll and a resize is inside the viewport: ${again.rect}`).toBe(true)
  })
})
