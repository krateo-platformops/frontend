/**
 * A long table whose columns are stacked keeps answering: to Tab, to the wheel, and while nobody does anything. From 100 rows on the table draws
 * only the rows in view and keeps their heights; stacked lines make those heights differ from row to row.
 */
/* eslint-disable no-await-in-loop -- one key press, one turn of the wheel after the other */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const ROWS = 120

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const text = (valueKey: string, stringValue: string, more = {}) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey, ...more })

// Rows of unequal height: some with one stacked line, some with several, some with a subject that wraps.
const row = (index: number) => [
  text('subject', `Request ${index}${index % 3 === 0 ? ': the nightly job of the reporting service stops halfway and has to be started again by hand' : ''}`),
  { color: 'blue', kind: 'tag', stringValue: 'Open', valueKey: 'status' },
  text('raisedBy', index % 2 === 0 ? 'ada.example@example.org, for the reporting team' : ''),
  text('updated', new Date(Date.UTC(2026, 10, 1, 8, index)).toISOString(), { format: 'datetime' }),
]

const open = async (page: Page) => {
  const snowplow = `http://localhost:${PORT}/sp`
  const columns = [{ title: 'Subject', valueKey: 'subject' }, ...[['Status', 'status'], ['Raised by', 'raisedBy'], ['Updated', 'updated']].map(([title, valueKey]) => ({ stackBelow: 560, title, valueKey }))]
  const fixtures: Record<string, unknown> = {
    'page-requests': widget('Flex', 'page-requests', { allowedResources: ['tables'], items: [{ resourceRefId: 'rows' }], vertical: true }, [{ allowed: true, id: 'rows', path: `/call?resource=tables&apiVersion=${api}&name=rows&namespace=krateo-public`, payload: {}, verb: 'GET' }]),
    rows: widget('Table', 'rows', { columns, dataSource: Array.from({ length: ROWS }, (_, index) => row(index)), fitContent: true }),
  }
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', async (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    await route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/requests')
  await expect(page.locator('.ant-table-virtual')).toBeVisible()
  await expect(page.locator('[class*="stackedPart"] time').first()).toBeVisible()
}

/** Fails, instead of waiting for the test to run out of time, when the page does not do it within a few seconds. */
const answers = async <T>(what: string, action: Promise<T>): Promise<T> => {
  action.catch(() => undefined)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new Error(`the page does not answer: ${what}`)) }, 5000)
  })
  return Promise.race([action, late]).finally(() => { clearTimeout(timer) })
}

/** What the last action moved into view is on the page. */
const nextFrame = (page: Page) => page.evaluate(() => new Promise<void>((resolve) => {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => { resolve() })
  })
}))

test.use({ viewport: { height: 844, width: 390 } })

test('Tab walks through the dates of a long stacked table, row after row', async ({ page }) => {
  await open(page)
  const focused: string[] = []
  for (let press = 0; press < 60; press += 1) {
    await answers(`Tab ${press + 1}`, page.keyboard.press('Tab'))
    // The rows that come into view are drawn in the next frame; nobody presses the key again before it.
    await answers(`drawing after Tab ${press + 1}`, nextFrame(page))
    const at = await answers(`after Tab ${press + 1}`, page.evaluate(() => (document.activeElement?.tagName === 'TIME' ? document.activeElement.closest('.ant-table-row')?.textContent ?? '' : '')))
    if (at) { focused.push(/Request (\d+)/.exec(at)?.[1] ?? '') }
  }
  // One date per row: every stop is the next row, none is skipped and none comes twice, past the rows first drawn.
  expect(focused.length).toBeGreaterThan(40)
  expect(focused).toEqual(focused.map((_, index) => String(index)))
})

test('a long stacked table scrolls to its last row', async ({ page }) => {
  await open(page)
  await page.locator('.ant-table-virtual').hover()
  const last = page.getByText(`Request ${ROWS - 1}`, { exact: true })
  for (let turn = 0; turn < 60 && await answers('looking for the last row', last.count()) === 0; turn += 1) {
    await answers(`turn ${turn + 1} of the wheel`, page.mouse.wheel(0, 500))
    await page.waitForTimeout(50)
  }
  await expect(last).toBeInViewport()
})

test('a long stacked table comes to rest', async ({ page }) => {
  await open(page)
  await page.mouse.move(5, 5)
  await page.waitForTimeout(1000)
  const changes = await answers('counting the changes', page.evaluate(() => new Promise<number>((resolve) => {
    let count = 0
    const observer = new MutationObserver((records) => { count += records.length })
    observer.observe(document.querySelector('.ant-table-virtual')!, { attributes: true, childList: true, subtree: true })
    setTimeout(() => {
      observer.disconnect()
      resolve(count)
    }, 1000)
  })))
  expect(changes).toBe(0)
})
