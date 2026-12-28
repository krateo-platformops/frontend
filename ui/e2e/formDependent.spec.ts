/**
 * Fields that depend on other fields (mockup screen 04), signed in: a Zone that waits for a Region and
 * says what to pick first, then says it is loading inside itself; a namespace list that answers 503 and
 * says so with Retry and Type it; and a Node port that says why it appeared.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 * `FORM_SHOTS=<dir>` also saves screenshots.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const stringSchema = JSON.stringify({
  title: 'form-options',
  type: 'object',
  required: ['region', 'zone', 'serviceType', 'nodePort'],
  properties: {
    region: { type: 'string', title: 'Region' },
    zone: { type: 'string', title: 'Zone', description: 'The zones of the region picked above.' },
    namespace: { type: 'string', title: 'Target namespace' },
    serviceType: { type: 'string', title: 'Service type', enum: ['ClusterIP', 'NodePort'] },
    nodePort: { type: 'integer', title: 'Node port', minimum: 30000, maximum: 32767 },
    // A third section: the form is framed (sections.ts isFramed), with its segments and every field in view.
    details: { type: 'object', title: 'Details', properties: { note: { type: 'string', title: 'Note' } } },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  form: widget('Form', 'form', {
    autocomplete: [
      { closed: true, name: 'region', resourceRefId: 'regions' },
      { closed: true, name: 'namespace', resourceRefId: 'namespaces' },
    ],
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    dependencies: [{ dependsOn: { name: 'region' }, extra: { key: 'region' }, name: 'zone', resourceRefId: 'zones' }],
    displayingDependencies: [{ dependsOn: { conditionType: 'value', name: 'serviceType', value: { stringValue: 'NodePort', type: 'string' } }, name: 'nodePort' }],
    initialValues: { serviceType: 'ClusterIP' },
    layout: 'vertical',
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Request sent' }, when: { status: [202] } }] },
    title: 'Form options',
  }, [ref('regions', 'restactions', 'regions'), ref('zones', 'restactions', 'zones'), ref('namespaces', 'restactions', 'namespaces')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }] }, [ref('form', 'forms', 'form')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

const fieldOf = (page: Page, id: string) => page.locator(`[id$="__${id}"]`).locator('xpath=ancestor::div[contains(concat(" ",@class," ")," ant-form-item ")][1]')

/** How long the zones answer takes, so the loading text can be seen. */
const ZONES_DELAY_MS = 1200

const openSignedIn = async (page: Page, counts: { namespaces: number }) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, PUBLIC_POST_PATHS: '/request-access/api/v1/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', async (route) => {
    const url = new URL(route.request().url())
    const name = url.searchParams.get('name') ?? ''
    if (name === 'regions') { return route.fulfill({ body: JSON.stringify({ status: ['europe-west3', 'us-east1'] }), contentType: 'application/json' }) }
    if (name === 'zones') {
      await new Promise((resolve) => { setTimeout(resolve, ZONES_DELAY_MS) })
      return route.fulfill({ body: JSON.stringify({ status: ['europe-west3-a', 'europe-west3-b'] }), contentType: 'application/json' })
    }
    if (name === 'namespaces') {
      counts.namespaces += 1
      return route.fulfill({ body: JSON.stringify({ message: 'unavailable' }), contentType: 'application/json', status: 503 })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await expect(page.locator('[id$="__zone"]')).toBeAttached()
}

const shot = async (page: Page, name: string) => {
  if (process.env.FORM_SHOTS) { await page.screenshot({ fullPage: false, path: `${process.env.FORM_SHOTS}/${name}.png` }) }
}

const pickRegion = async (page: Page) => {
  await page.locator('[id$="__region"]').click({ force: true })
  await page.getByTitle('europe-west3').click()
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme, viewport: { height: 1000, width: 1280 } })

    test('a dependent field says what to pick first, then that it is loading, inside itself', async ({ page }) => {
      await openSignedIn(page, { namespaces: 0 })
      const zone = fieldOf(page, 'zone')
      // Before a region: disabled, and the placeholder says what to pick.
      await expect(zone.locator('.ant-select-placeholder')).toHaveText('Choose the region first')
      await expect(zone.locator('.ant-select-disabled')).toBeVisible()
      await expect(page.getByText(/waiting for/i)).toHaveCount(0)
      await shot(page, `zone-waiting-${scheme}`)
      // After: loading inside the field, no page spinner, the help line stays.
      await pickRegion(page)
      await expect(zone.locator('.ant-select-placeholder')).toHaveText('Loading zone options for europe-west3…')
      await expect(page.locator('.ant-spin')).toHaveCount(0)
      await expect(zone.getByText('The zones of the region picked above.')).toBeVisible()
      await shot(page, `zone-loading-${scheme}`)
      await expect(zone.locator('.ant-select-placeholder')).toHaveText('Select…')
      await expect(zone.locator('.ant-select-disabled')).toHaveCount(0)
    })

    test('a list that fails to load names the status, retries, and lets the person type', async ({ page }) => {
      const counts = { namespaces: 0 }
      await openSignedIn(page, counts)
      const line = page.getByRole('status').filter({ hasText: 'Couldn’t load' })
      await expect(line).toContainText('Couldn’t load the choices for target namespace: the list answered 503. You can type one instead.')
      await shot(page, `namespaces-failed-${scheme}`)
      const before = counts.namespaces
      await line.getByRole('button', { name: 'Retry' }).click()
      await expect.poll(() => counts.namespaces).toBeGreaterThan(before)
      await line.getByRole('button', { name: 'Type it' }).click()
      await expect(line).toHaveCount(0)
      const input = page.locator('input[id$="__namespace"]')
      await expect(input).toBeVisible()
      await input.fill('team-own')
      await expect(input).toHaveValue('team-own')
    })

    test('a field a rule revealed, drawn right under the field that reveals it, carries no note: the cause is in plain sight', async ({ page }) => {
      await openSignedIn(page, { namespaces: 0 })
      await expect(page.locator('[id$="__nodePort"]')).toHaveCount(0)
      await page.getByText('NodePort', { exact: true }).click()
      await expect(page.locator('[id$="__nodePort"]')).toHaveCount(1)
      await expect(page.getByText(/Shown because/)).toHaveCount(0)
      await shot(page, `nodeport-${scheme}`)
      await page.getByText('ClusterIP', { exact: true }).click()
      await expect(page.locator('[id$="__nodePort"]')).toHaveCount(0)
    })
  })
}
