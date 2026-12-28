/**
 * A Form in a drawer keeps its `secondaryActions` ("Test connection") in the drawer's footer, beside Cancel and the primary,
 * also after a value was typed (they run with the CURRENT values, so that is when they are needed), and at 390 px the buttons
 * wrap under each other instead of being cut off.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 * `FORM_SHOTS=<dir>` also saves a screenshot of the edited drawer at 1240 and 390 px.
 */
import { expect, test, type Page } from '@playwright/test'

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

const schema = JSON.stringify({ properties: { host: { title: 'Host', type: 'string' }, port: { title: 'Port', type: 'string' } }, title: 'Connection', type: 'object' })
const post = (id: string) => ({ allowed: true, id, path: `/call?resource=connections&apiVersion=${api}&name=db&namespace=krateo-system&op=${id}`, payload: {}, verb: 'POST' })

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'drawer-content': widget('Flex', 'drawer-content', { allowedResources: ['descriptions', 'forms'], items: [{ resourceRefId: 'what' }, { resourceRefId: 'fix-form' }], vertical: true }, [ref('what', 'descriptions', 'what'), ref('fix-form', 'forms', 'fix-form')]),
  'fix-form': widget('Form', 'fix-form', { actions: { rest: [{ id: 'save', resourceRefId: 'save', type: 'rest' }, { id: 'check', resourceRefId: 'check', type: 'rest' }] }, buttonConfig: { primary: { label: 'Save connection' } }, initialValues: { host: 'db.internal', port: '5432' }, layout: 'vertical', secondaryActions: [{ actionId: 'check', label: 'Test connection' }], stringSchema: schema, submitActionId: 'save', title: 'Connection' }, [post('save'), post('check')]),
  'open-fix': widget('Button', 'open-fix', { actions: { openDrawer: [{ id: 'fix', resourceRefId: 'drawer-content', title: 'Connection', type: 'openDrawer' }] }, clickActionId: 'fix', label: 'Edit connection', type: 'primary' }, [ref('drawer-content', 'flexes', 'drawer-content')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['buttons'], items: [{ resourceRefId: 'open-fix' }], vertical: true }, [ref('open-fix', 'buttons', 'open-fix')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  what: widget('Descriptions', 'what', { bordered: true, column: 1, items: [{ label: 'Namespace', value: 'team-payments' }, { label: 'Kind', value: 'Deployment' }] }),
}

const openPage = async (page: Page) => {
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
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await page.getByRole('button', { name: 'Edit connection' }).first().click()
}

for (const width of [1240, 390]) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { height: 900, width } })

    test('the edited drawer form still has Test connection, inside the footer and inside the window', async ({ page }) => {
      await openPage(page)
      const drawer = page.locator('.ant-drawer-body')
      await expect(drawer.locator('[id$="__host"]')).toBeVisible()
      // the slide-in is done when the drawer's right edge is the screen's
      await expect.poll(async () => {
        const edge = (await page.locator('.ant-drawer-content-wrapper').last().boundingBox())!
        return Math.round(edge.x + edge.width)
      }).toBe(width)
      await drawer.locator('[id$="__host"]').fill('db.other')
      await expect(page.locator('[data-form-unsaved]')).toBeVisible()
      const check = page.getByRole('button', { name: 'Test connection' })
      await expect(check).toBeVisible()
      const footer = page.locator('[data-form-drawer-footer]')
      const box = (await check.boundingBox())!
      const bounds = (await footer.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
      await expect(page.getByRole('button', { name: 'Save connection' })).toBeVisible()
      if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/drawer-secondary-${width}.png` }) }
    })
  })
}
