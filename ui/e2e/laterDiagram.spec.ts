/**
 * THE DIAGRAM'S CODE ARRIVES AFTER THE PAGE. It is fetched when a diagram is first drawn, so two things a person can meet are
 * checked on the built app: while it is on its way the card holds its place, and when it cannot be fetched there is a sentence
 * and a button that reloads the page and fetches it again.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const ref = (id: string, resource: string, name: string) => ({
  allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET',
})
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const node = (uid: string, name: string, parents: string[] = []) => ({
  date: '2026-09-20T00:00:00Z', kind: 'Deployment', name, namespace: 'demo', parentRefs: parents.map((parent) => ({ uid: parent })), resourceVersion: '1', uid, version: 'apps/v1',
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'nav', width: 236 } }, [ref('nav', 'menus', 'nav')]),
  diagram: widget('FlowChart', 'diagram', { data: [node('a', 'web'), node('b', 'svc', ['a'])] }),
  nav: widget('Menu', 'nav', { items: [{ label: 'Diagramma', order: 1, path: '/diagramma', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page')]),
  page: widget('Flex', 'page', { allowedResources: ['flowcharts'], items: [{ resourceRefId: 'diagram' }], vertical: true }, [ref('diagram', 'flowcharts', 'diagram')]),
  'user-locale': { status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: 'it', state: 'ready' } },
}
const DIAGRAM_CODE = /\/assets\/(FlowChart|DependencyGraph)[^/]*\.js$/

const open = async (page: Page) => {
  const snowplow = 'http://localhost:9/sp'
  await page.addInitScript(() => { localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture', groups: [], user: { displayName: 'Ada', username: 'ada' } })) })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route(`${snowplow}/**`, (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
}

const shot = async (page: Page, name: string) => {
  if (process.env.PICTURES) { await page.screenshot({ path: `${process.env.PICTURES}/${name}-${page.viewportSize()?.width}.png` }) }
}

for (const width of [1240, 390]) {
  test.describe(`at ${width}`, () => {
    test.use({ locale: 'it-IT', viewport: { height: 800, width } })

    test('while the code is on its way the card holds its place, then draws the diagram', async ({ page }) => {
      await open(page)
      let release!: () => void
      const held = new Promise<void>((resolve) => { release = resolve })
      await page.route(DIAGRAM_CODE, async (route) => {
        await held
        await route.continue()
      })
      await page.goto('/diagramma')
      await expect(page.locator('[data-widget-renderer]').first()).toBeAttached()
      await page.waitForTimeout(800)
      await shot(page, 'diagram-loading')
      release()
      await expect(page.locator('canvas').first()).toBeVisible()
      await page.waitForTimeout(800)
      await shot(page, 'diagram-finished')
    })

    test('a diagram whose code cannot be fetched says so, and reloading fetches it again', async ({ page }) => {
      await open(page)
      let away = true
      let asked = 0
      await page.route(DIAGRAM_CODE, async (route) => {
        asked += 1
        await (away ? route.abort('internetdisconnected') : route.continue())
      })
      await page.goto('/diagramma')
      // the tab reloads once by itself for a missing file; the card with its sentence stands after that
      const reload = page.getByRole('button', { name: 'Ricarica la pagina' })
      await expect(reload).toBeVisible({ timeout: 15_000 })
      await expect(page.getByText('Impossibile caricare questa parte della pagina')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Riprova' })).toHaveCount(0)
      await shot(page, 'diagram-failed')
      const before = asked
      away = false
      await reload.click()
      await expect(page.locator('canvas').first()).toBeVisible()
      expect(asked, 'the code was asked for again').toBeGreaterThan(before)
    })
  })
}
