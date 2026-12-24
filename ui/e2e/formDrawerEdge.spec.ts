/**
 * In a drawer a Form sits on the drawer's content edge, like the widgets beside it. The real Drawer is
 * opened from a Button's `openDrawer` action on a signed-in page, and holds a Descriptions above a
 * flat Form (the shape of the Fix-tag drawer): the Descriptions' left edge and the first field's left
 * edge are the same x. The same Form on a page is unchanged (its fields keep the connector inset).
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 * `FORM_SHOTS=<dir>` also saves a screenshot of the open drawer, light and dark.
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

const flatSchema = JSON.stringify({
  properties: { key: { description: 'Tag key to set', title: 'Tag key', type: 'string' }, value: { description: 'Tag value to set', title: 'Tag value', type: 'string' } },
  required: ['key', 'value'],
  title: 'Fix tag',
  type: 'object',
})

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'drawer-content': widget('Flex', 'drawer-content', { allowedResources: ['descriptions', 'forms'], items: [{ resourceRefId: 'what' }, { resourceRefId: 'fix-form' }], vertical: true }, [ref('what', 'descriptions', 'what'), ref('fix-form', 'forms', 'fix-form')]),
  'fix-form': widget('Form', 'fix-form', { buttonConfig: { primary: { label: 'Apply tag' } }, layout: 'vertical', stringSchema: flatSchema, submitPost: { path: '/fix', responses: [{ result: { status: 'success', title: 'Done' }, when: { status: [200] } }] }, title: 'Fix tag' }),
  'open-fix': widget('Button', 'open-fix', { actions: { openDrawer: [{ id: 'fix', resourceRefId: 'drawer-content', title: 'Fix tag', type: 'openDrawer' }] }, clickActionId: 'fix', label: 'Fix tag', type: 'primary' }, [ref('drawer-content', 'flexes', 'drawer-content')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['buttons', 'forms'], items: [{ resourceRefId: 'open-fix' }, { resourceRefId: 'fix-form' }], vertical: true }, [ref('open-fix', 'buttons', 'open-fix'), ref('fix-form', 'forms', 'fix-form')]),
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
  await expect(page.getByRole('button', { name: 'Fix tag' })).toBeVisible()
}

/** the left edge of the field's control box (the input's own 8px of border and padding sit inside it) */
const left = async (locator: ReturnType<Page['locator']>) => (await locator.first().boundingBox())!.x

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme, viewport: { height: 900, width: 1280 } })

    test('the real Drawer: the Descriptions and the first field start at the same x, and so does the field on the page', async ({ page }) => {
      await openPage(page)
      const pageField = await left(page.locator('.ant-form-item-control-input'))
      const pageForm = await left(page.locator('[data-inside-drawer]'))
      // the field steps left by its connector and inset, on a page as in a drawer: its control starts on the content edge
      expect(Math.abs(pageField - pageForm)).toBeLessThanOrEqual(1)
      await page.getByRole('button', { name: 'Fix tag' }).click()
      const drawer = page.locator('.ant-drawer-body')
      await expect(drawer.locator('[id$="__key"]')).toBeVisible()
      await expect(drawer.locator('[data-inside-drawer="true"]')).toBeVisible()
      // the slide-in is done when the drawer's right edge is the screen's
      await expect.poll(async () => {
        const box = (await page.locator('.ant-drawer-content-wrapper').boundingBox())!
        return Math.round(box.x + box.width)
      }).toBe(1280)
      const description = await left(drawer.locator('.ant-descriptions'))
      const field = await left(drawer.locator('.ant-form-item-control-input').first())
      if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/drawer-real-${scheme}.png` }) }
      expect(Math.abs(field - description)).toBeLessThanOrEqual(1)
    })
  })
}
