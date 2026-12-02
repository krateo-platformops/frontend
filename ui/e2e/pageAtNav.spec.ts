/**
 * THE PAGE READ STARTS WHEN NAV ANSWERS, NOT WHEN THE SHELL HAS RENDERED (components/Shell/NavRoutesPrefetch).
 *
 * snowplow's bench (run 32, frontend 1.8.97) put the dashboard page read at p50 447 ms into a first visit
 * although the NAV answer, which says which page the address shows, arrived at ~105-125 ms, and the page's
 * own chain took ~220 ms. WidgetPage mounts in the Layout's content slot, so it mounted only after
 * app-shell had answered AND rendered; its read waited for that, not for data. A landing on `/` is run
 * through the real built app with the stubbed /call answers under the test's control (no wall-clock
 * compared; order is read from one event log):
 *
 *   - with NAV answered and app-shell HELD, the page is requested, and so is its child, once each
 *   - the address leaves the page before anything answers: the page is not drawn, and its answer starts
 *     no read for a page that is no longer the address (the cascade's "wanted" is the route, not an observer)
 *   - control, no NAV: with app-shell held nothing but the shell is requested
 */
import { expect, test, type Page } from '@playwright/test'

const TOKEN = 'SYNTHETIC-TOKEN-never-leaves'
const api = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, resource: string, name: string) => ({
  allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET',
})
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const NAV = `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  hello: widget('Paragraph', 'hello', { text: 'The dashboard page body' }),
  other: widget('Paragraph', 'other', { text: 'The other page body' }),
  'page-dashboard': widget('Flex', 'page-dashboard', { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'hello' }] }, [ref('hello', 'paragraphs', 'hello')]),
  'page-other': widget('Flex', 'page-other', { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'other' }] }, [ref('other', 'paragraphs', 'other')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', {
    items: [
      { label: 'Dashboard', order: 1, path: '/dashboard', resourceRefId: 'page' },
      { label: 'Other', order: 2, path: '/other', resourceRefId: 'page-2' },
    ],
  }, [ref('page', 'flexes', 'page-dashboard'), ref('page-2', 'flexes', 'page-other')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

type Event = `answered:${string}` | `requested:${string}`

const land = async (page: Page, nav: string, held: string[], startAt = '/') => {
  const snowplow = 'http://localhost:4174/sp'
  const events: Event[] = []
  const gates = new Map(held.map((name) => {
    let open!: () => void
    const closed = new Promise<void>((resolve) => { open = resolve })
    return [name, { closed, open }] as const
  }))
  await page.addInitScript((token) => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: token, user: { displayName: 'Ada', username: 'ada' } }))
  }, TOKEN)
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: nav, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', async (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const body = fixtures[name]
    if (body) { events.push(`requested:${name}`) }
    await gates.get(name)?.closed
    if (body) { events.push(`answered:${name}`) }
    await route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(startAt)
  return {
    events,
    release: (name: string) => { gates.get(name)?.open() },
    requested: async (name: string) => { await expect.poll(() => events.includes(`requested:${name}`), { message: `${name} is requested` }).toBe(true) },
  }
}

const reads = (events: Event[], name: string) => events.filter((event) => event === `requested:${name}`).length

test('with NAV answered and app-shell held, the page and its child are requested, once each', async ({ page }) => {
  const landing = await land(page, NAV, ['app-shell'])
  await landing.requested('app-shell')
  await landing.requested('page-dashboard')
  await landing.requested('hello')
  expect(landing.events, 'the shell has not answered: nothing waited for it').not.toContain('answered:app-shell')
  landing.release('app-shell')
  await expect(page.getByText('The dashboard page body')).toBeVisible()
  await expect(page).toHaveURL(/\/dashboard$/)
  expect(reads(landing.events, 'page-dashboard'), 'the page is read once: WidgetPage joins the early read').toBe(1)
  expect(reads(landing.events, 'hello'), 'its child is read once').toBe(1)
  expect(reads(landing.events, 'sidebar-nav'), 'the Menu is read once').toBe(1)
})

test('a landing directly on the page reads it from the NAV answer too, once, with the shell held', async ({ page }) => {
  const landing = await land(page, NAV, ['app-shell'], '/dashboard')
  await landing.requested('page-dashboard')
  expect(landing.events, 'the shell has not answered: nothing waited for it').not.toContain('answered:app-shell')
  landing.release('app-shell')
  await expect(page.getByText('The dashboard page body')).toBeVisible()
  expect(reads(landing.events, 'page-dashboard')).toBe(1)
  expect(reads(landing.events, 'sidebar-nav'), 'the key matches the Menu\'s own: NAV is read once').toBe(1)
})

test('the page-load marks are written in order: nav-answer, page-read-start, page-answer, page-drawn', async ({ page }) => {
  const landing = await land(page, NAV, [])
  await expect(page.getByText('The dashboard page body')).toBeVisible()
  const marks = await page.evaluate(() => ['krateo:nav-answer', 'krateo:page-read-start', 'krateo:page-answer', 'krateo:page-drawn']
    .map((name) => ({ at: performance.getEntriesByName(name)[0]?.startTime ?? -1, name })))
  expect(marks.every(({ at }) => at >= 0), 'each mark exists').toBe(true)
  expect(marks.map(({ at }) => at), 'in order').toEqual([...marks.map(({ at }) => at)].sort((left, right) => left - right))
  expect(reads(landing.events, 'sidebar-nav')).toBe(1)
})

test('leaving the page before anything answers draws the new page and starts no read for the old one', async ({ page }) => {
  const landing = await land(page, NAV, ['app-shell', 'page-dashboard'])
  await landing.requested('page-dashboard')
  // The address moves to the other page while the dashboard's answer is still in flight.
  await page.evaluate(() => {
    window.history.pushState({}, '', '/other')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  landing.release('page-dashboard')
  await expect.poll(() => landing.events.includes('answered:page-dashboard')).toBe(true)
  landing.release('app-shell')
  await expect(page.getByText('The other page body')).toBeVisible()
  await expect(page.getByText('The dashboard page body')).toHaveCount(0)
  expect(reads(landing.events, 'hello'), 'the dashboard\'s answer started no read once the address left it').toBe(0)
})

test('control: without NAV, only the shell is requested while it is held', async ({ page }) => {
  const landing = await land(page, '', ['app-shell'])
  await landing.requested('app-shell')
  // A fixed window can only miss a request that is coming late, never invent one.
  await page.waitForTimeout(1000)
  expect(landing.events).toEqual(['requested:app-shell'])
})
