/**
 * THE SHELL'S DECLARED PARTS ARE READ THE MOMENT THE APP-SHELL ANSWERS (hooks/prefetchChildren.ts,
 * components/RefChild/renderedChildren.ts).
 *
 * A real browser against a stubbed snowplow whose answers a test holds and releases.
 *   header-context   the Layout's `headerContext`, named by the app-shell's answer and listed in its
 *                    resourcesRefs: read with the Layout's other children, not after the Layout has
 *                    rendered the header
 *   app-theme        a Layout `effects` entry, named by the app-shell's answer: read with the Layout's
 *                    other children (the sider's Flex). That it starts before the Layout RENDERS, not
 *                    after, is not observable from a request log without a timing threshold; it is
 *                    proven in hooks/prefetchChildren.test.ts (prefetchableChildEndpoints names it) and
 *                    components/RefChild/renderedChildren.test.tsx (what the Layout mounts = what it declares).
 * Each is still read exactly once: the header's and the Theme's own queries join the prefetched read.
 */
import { expect, test, type Page } from '@playwright/test'

const TOKEN = 'SYNTHETIC-TOKEN-never-leaves'
const api = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, resource: string, name: string) => ({
  allowed: true, id, path: `/call?apiVersion=${encodeURIComponent(api)}&resource=${resource}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET',
})
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { effects: ['theme'], hasSider: true, headerContext: 'header-context', sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content'), ref('theme', 'themes', 'app-theme'), ref('header-context', 'flexes', 'header-context')]),
  'app-theme': widget('Theme', 'app-theme', {}),
  'header-context': widget('Flex', 'header-context', { allowedResources: [], items: [] }),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: [], items: [], vertical: true }),
}

type Event = `answered:${string}` | `requested:${string}`

const land = async (page: Page, held: string[]) => {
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
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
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
  await page.goto('/')
  return {
    events,
    release: (name: string) => { gates.get(name)?.open() },
    requested: async (name: string) => { await expect.poll(() => events.includes(`requested:${name}`), { message: `${name} is requested` }).toBe(true) },
  }
}

const reads = (events: Event[], name: string) => events.filter((event) => event === `requested:${name}`).length

test('the header-context is read once the app-shell names it, and not before', async ({ page }) => {
  const landing = await land(page, ['app-shell', 'header-context'])
  await landing.requested('app-shell')
  expect(landing.events, 'no endpoint is built in code: it is not requested before the shell answers').not.toContain('requested:header-context')
  landing.release('app-shell')
  await landing.requested('header-context')
  expect(landing.events).not.toContain('answered:header-context')
  landing.release('header-context')
})

test('the Theme effect is read with the Layout\'s other children, the moment the app-shell answers', async ({ page }) => {
  const landing = await land(page, ['app-shell', 'app-theme', 'sider-content'])
  await landing.requested('app-shell')
  expect(landing.events, 'the Theme is not named before the shell answers').not.toContain('requested:app-theme')
  landing.release('app-shell')
  // Both of the Layout's children are asked for with the shell's Layout still unrendered or just rendered,
  // and both are held: neither can have been asked for because the other answered.
  await landing.requested('sider-content')
  await landing.requested('app-theme')
  expect(landing.events).not.toContain('answered:app-theme')
  expect(landing.events).not.toContain('answered:sider-content')
  landing.release('app-theme')
  landing.release('sider-content')
  await expect(page.locator('body')).toBeVisible()
})

test('each is still read exactly once', async ({ page }) => {
  const landing = await land(page, [])
  await landing.requested('app-theme')
  await landing.requested('header-context')
  await landing.requested('sider-content')
  // The shell has settled when the header's and the sider's reads have answered.
  await expect.poll(() => ['app-theme', 'header-context', 'sider-content'].every((name) => landing.events.includes(`answered:${name}`))).toBe(true)
  await page.waitForTimeout(500)
  for (const name of Object.keys(fixtures)) {
    expect(reads(landing.events, name), `${name} is read once`).toBe(1)
  }
})
