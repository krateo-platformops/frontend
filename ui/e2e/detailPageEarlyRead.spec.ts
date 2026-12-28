/**
 * THE PAGE'S READ STARTS WITH THE NAV ANSWER, ALSO FOR A PATH WITH PARAMETERS, and there is ONE per opening,
 * also for a name with an encoded slash or a percent sign, opened and reopened.
 *
 * The shell's own answer is held back, so nothing can draw a page: the page is requested all the same. It is then let
 * through, the page is drawn, and no second request follows. Signed in; every backend is mocked with `page.route`.
 */
import { expect, test } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })

const PAGES: [string, string][] = [
  ['/dashboard', 'page-dashboard'],
  ['/compositions/{namespace}/{name}', 'page-composition'],
  ['/blueprints/{namespace}/{name}', 'page-blueprint'],
  ['/alerts/{namespace}/{name}', 'page-alert'],
]
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: PAGES.map(([path, name], order) => ({ label: name, order, path, resourceRefId: name })) }, PAGES.map(([, name]) => ref(name, 'paragraphs', name))),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  ...Object.fromEntries(PAGES.map(([, name]) => [name, widget('Paragraph', name, { text: `This is ${name}` })])),
}

const ADDRESSES: [string, string][] = [
  ['/dashboard', 'page-dashboard'],
  ['/compositions/krateo-system/demo-01?apiVersion=composition.krateo.io%2Fv1-0-0&kind=DemoApp', 'page-composition'],
  ['/blueprints/krateo-system/my-chart', 'page-blueprint'],
  ['/alerts/krateo-system/disk-full', 'page-alert'],
  ['/compositions/krateo-system/caf%C3%A9%20one', 'page-composition'],
  ['/compositions/krateo-system/team%2Fdemo', 'page-composition'],
  ['/compositions/krateo-system/100%25-done', 'page-composition'],
]

for (const [address, name] of ADDRESSES) {
  test(`${address}: read with the menu answer, and once`, async ({ page }) => {
    const reads: string[] = []
    let letShellThrough: () => void = () => undefined
    const shellHeld = new Promise<void>((resolve) => { letShellThrough = resolve })
    const snowplow = `http://localhost:${PORT}/sp`
    await page.addInitScript(() => {
      window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
    })
    await page.route('**/config/config.json', (route) => route.fulfill({
      body: JSON.stringify({
        api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, SNOWPLOW_API_BASE_URL: snowplow },
        params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
      }),
      contentType: 'application/json',
    }))
    await page.route('**/sp/**', async (route) => {
      const asked = new URL(route.request().url()).searchParams.get('name') ?? ''
      if (asked.startsWith('page-')) { reads.push(asked) }
      if (asked === 'app-shell') { await shellHeld }
      const body = fixtures[asked]
      await route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
    })

    await page.goto(address)
    await expect.poll(() => reads.length, { message: 'the page is requested while the shell is still held' }).toBe(1)
    letShellThrough()
    await expect(page.getByText(`This is ${name}`)).toBeVisible()
    // The nav and the page are drawn: a second read would have been made by now.
    await page.waitForLoadState('networkidle')
    expect(reads).toEqual([name])
    // Opened again on the same address: one more read, no more.
    await page.reload()
    await expect(page.getByText(`This is ${name}`)).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(reads).toEqual([name, name])
  })
}
