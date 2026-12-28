/**
 * A BUILDER'S CODE ARRIVES AFTER THE PAGE. It is fetched when a Builder is first opened: while it is on its way the page holds its
 * place, and when it cannot be fetched there is a sentence and a button that reloads and gets it.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { expect, test, type Page } from '@playwright/test'
import { load } from 'js-yaml'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'nav', width: 236 } }, [{ allowed: true, id: 'nav', path: `/call?resource=menus&apiVersion=${api}&name=nav&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
  nav: widget('Menu', 'nav', { allowedResources: ['flexes'], items: [{ icon: 'fa-gauge', label: 'Panoramica', order: 1, path: '/panoramica' }], mode: 'inline' }),
  'user-locale': { status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: 'it', state: 'ready' } },
}
const builder = (name: string) => load(readFileSync(fileURLToPath(new URL(`../src/builders/fixtures/${name}.builder.yaml`, import.meta.url)), 'utf8'))
const BUILDERS = [
  { name: 'builder', route: '/blueprint-builder/compose', start: 'Inizia un chart' },
  // the Page Builder's code holds the widget kinds and their schemas, which the start program no longer carries
  { name: 'page-builder', route: '/portal-builder/compose', start: 'Inizia una pagina' },
]

/** Every script the start page does not ask for: what a Builder fetches when it is opened. */
const laterScripts = async (page: Page) => {
  const atStart = new Set<string>()
  page.on('request', (request) => {
    if (request.resourceType() === 'script') { atStart.add(request.url()) }
  })
  await page.goto('/profile')
  await expect(page.getByRole('banner')).toBeVisible()
  await page.waitForLoadState('networkidle')

  // A copy: the listener goes on adding what is asked for afterwards.
  const known = new Set(atStart)

  return (url: URL) => url.pathname.startsWith('/assets/') && url.pathname.endsWith('.js') && !known.has(url.href)
}

const open = async (page: Page) => {
  const snowplow = 'http://localhost:9/sp'
  await page.addInitScript(() => { localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture', groups: [], user: { displayName: 'Ada', username: 'ada' } })) })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, BUILDERS_NAMESPACE: 'krateo-system', EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route(`${snowplow}/**`, (route) => {
    const url = new URL(route.request().url())
    const body = url.pathname.endsWith('/list') && url.searchParams.get('category') === 'builders' ? [builder('blueprint-builder'), builder('portal-builder')] : fixtures[url.searchParams.get('name') ?? '']

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
}

const shot = async (page: Page, name: string) => {
  if (process.env.PICTURES) { await page.screenshot({ path: `${process.env.PICTURES}/${name}-${page.viewportSize()?.width}.png` }) }
}

/** Open the Builder from inside the running app, so that only its own code is asked for. */
const goToBuilder = (page: Page, route: string) => page.evaluate((to) => {
  window.history.pushState({}, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
}, route)

for (const width of [1240, 390]) {
  test.describe(`at ${width}`, () => {
    test.use({ locale: 'it-IT', viewport: { height: 800, width } })

    for (const { name, route, start } of BUILDERS) {
      test(`${name}: while the Builder is on its way the page holds its place, then draws it`, async ({ page }) => {
        await open(page)
        const later = await laterScripts(page)
        let release!: () => void
        const held = new Promise<void>((resolve) => { release = resolve })
        let asked = 0
        await page.route(later, async (route) => {
          asked += 1
          await held
          await route.continue()
        })
        await goToBuilder(page, route)
        await expect.poll(() => asked).toBeGreaterThan(0)
        await page.waitForTimeout(800)
        await shot(page, `${name}-loading`)
        release()
        await expect(page.getByRole('button', { name: start })).toBeVisible({ timeout: 15_000 })
        await page.waitForTimeout(1500)
        await shot(page, `${name}-finished`)
      })

      test(`${name}: a Builder whose code cannot be fetched says so, and reloading gets it`, async ({ page }) => {
        await open(page)
        const later = await laterScripts(page)
        let away = true
        await page.route(later, async (route) => { await (away ? route.abort('internetdisconnected') : route.continue()) })
        await goToBuilder(page, route)
        const reload = page.getByRole('button', { name: 'Ricarica la pagina' })
        await expect(reload).toBeVisible({ timeout: 15_000 })
        await expect(page.getByRole('banner'), 'the shell stays').toBeVisible()
        await expect(page.getByText('Impossibile caricare questa parte della pagina')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Riprova' })).toHaveCount(0)
        await shot(page, `${name}-failed`)
        away = false
        await reload.click()
        await expect(page.getByRole('button', { name: start })).toBeVisible({ timeout: 15_000 })
      })
    }
  })
}
