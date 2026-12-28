/**
 * The note under a field a rule revealed ("Shown because Service type is NodePort"): it is written when the field that
 * reveals it is somewhere else on the form, and left out when that field is drawn right before it, where the cause is
 * in plain sight. Signed in, a form drawn from a mocked `stringSchema`; nothing leaves the machine.
 * `E2E_SHOTS=<dir>` saves a picture of each case, `E2E_UI_LANG=it` draws it in Italian, `E2E_DARK=1` in the dark theme.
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

const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'
const SHOTS = process.env.E2E_SHOTS ?? ''
const LANG = process.env.E2E_UI_LANG ?? 'en'
const DARK = process.env.E2E_DARK === '1'

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const schemaOf = (between: boolean) => JSON.stringify({
  title: 'form-options',
  type: 'object',
  required: between ? ['serviceType', 'label', 'nodePort'] : ['serviceType', 'nodePort'],
  properties: {
    serviceType: { type: 'string', title: 'Service type', enum: ['ClusterIP', 'NodePort'] },
    ...(between ? { label: { type: 'string', title: 'Label' } } : {}),
    nodePort: { type: 'integer', title: 'Node port', minimum: 30000, maximum: 32767 },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixturesFor = (between: boolean): Record<string, unknown> => ({
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  form: widget('Form', 'form', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    displayingDependencies: [{ dependsOn: { conditionType: 'value', name: 'serviceType', value: { stringValue: 'NodePort', type: 'string' } }, name: 'nodePort' }],
    initialValues: { serviceType: 'ClusterIP' },
    layout: 'vertical',
    stringSchema: schemaOf(between),
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Request sent' }, when: { status: [202] } }] },
    title: 'Form options',
  }, []),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }] }, [ref('form', 'forms', 'form')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
})

const open = async (page: Page, width: number, between: boolean) => {
  await page.setViewportSize({ height: 900, width })
  const fixtures = fixturesFor(between)
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: LANG, state: 'ready' } }), contentType: 'application/json' })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await expect(page.getByText('Service type').first()).toBeVisible()
}

const NODE_PORT = 'NodePort'
const note = (page: Page) => page.getByText(LANG === 'it' ? /Mostrato perché/ : /Shown because/)

test.use({ colorScheme: DARK ? 'dark' : 'light' })

for (const width of [1240, 390]) {
  test.describe(`${width}px`, () => {
    test('the field that reveals it is drawn right before it: no note', async ({ page }) => {
      await open(page, width, false)
      await expect(page.locator('[id$="__nodePort"]')).toHaveCount(0)
      await page.locator('[id$="__serviceType"]').click({ force: true })
      await page.getByTitle(NODE_PORT).click()
      await expect(page.locator('[id$="__nodePort"]')).toHaveCount(1)
      await expect(page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')).toHaveCount(0)
      await expect(note(page)).toHaveCount(0)
      if (SHOTS) { await page.screenshot({ path: `${SHOTS}/reveal-adjacent-${LANG}-${DARK ? 'dark' : 'light'}-${width}.png` }) }
    })

    test('another field stands between them: the note says why the field is there', async ({ page }) => {
      await open(page, width, true)
      await expect(page.locator('[id$="__nodePort"]')).toHaveCount(0)
      await page.locator('[id$="__serviceType"]').click({ force: true })
      await page.getByTitle(NODE_PORT).click()
      await expect(page.locator('[id$="__nodePort"]')).toHaveCount(1)
      await expect(page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')).toHaveCount(0)
      await expect(note(page)).toHaveCount(1)
      await expect(note(page)).toBeVisible()
      if (SHOTS) { await page.screenshot({ path: `${SHOTS}/reveal-between-${LANG}-${DARK ? 'dark' : 'light'}-${width}.png` }) }
      await page.locator('[id$="__serviceType"]').click({ force: true })
      await page.getByTitle('ClusterIP').click()
      await expect(note(page)).toHaveCount(0)
    })
  })
}
