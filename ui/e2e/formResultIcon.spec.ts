/**
 * A CR `icon` in a Form Result (a `submitPost` response) is drawn like antd's own status icon: the Result's icon
 * size (a theme token, not 1em) and the colour of its status. antd sizes only an `.anticon`, and the icon is a
 * FontAwesome svg, so it used to draw at 1em: a 15x12 envelope where a 66px icon belongs. jsdom lays nothing
 * out, so this submits a real form in a browser and measures the glyph on screen.
 *
 * snowplow, the config and the submit are mocked with `page.route`; nothing leaves the machine.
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

const schema = JSON.stringify({ properties: { name: { title: 'Name', type: 'string' } }, type: 'object' })

const fixtures = (status: string): Record<string, unknown> => ({
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  form: widget('Form', 'form', { buttonConfig: { primary: { label: 'Send' } }, layout: 'vertical', stringSchema: schema, submitPost: { path: '/intake/requests', responses: [{ result: { icon: 'fa-envelope', status, subtitle: 'We sent a link to confirm your address.', title: 'Check your inbox' }, when: { status: [202] } }] }, title: 'Request' }),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }] }, [ref('form', 'forms', 'form')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
})

const submit = async (page: Page, status: string) => {
  const snowplow = `http://localhost:${PORT}/sp`
  const data = fixtures(status)
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, PUBLIC_POST_PATHS: '/intake/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = data[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.route('**/intake/requests', (route) => route.fulfill({ body: '{}', contentType: 'application/json', status: 202 }))
  await page.goto('/new')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Check your inbox')).toBeVisible()
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1440, 390]) {
    test.describe(`${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { height: 900, width } })

      for (const status of ['info', 'success', 'error']) {
        test(`a ${status} Result's icon is the intended glyph, at the Result's icon size, in the status colour`, async ({ page }) => {
          await submit(page, status)
          const icon = page.locator('.ant-result-icon')
          const glyph = icon.locator('svg')
          await expect(glyph).toHaveAttribute('data-icon', 'envelope')
          const measured = await icon.evaluate((node) => {
            const svg = node.querySelector('svg')!.getBoundingClientRect()
            const holder = node.querySelector('span')!
            return { centre: Math.abs(svg.x + svg.width / 2 - (node.getBoundingClientRect().x + node.getBoundingClientRect().width / 2)), color: getComputedStyle(node.querySelector('svg')!).color, fontSize: parseFloat(getComputedStyle(holder).fontSize), height: svg.height, status: getComputedStyle(node).color }
          })
          // 1em would be 15px: the icon is the size antd gives its own status icons (the token is 3 x the h3 size)
          expect(measured.fontSize).toBeGreaterThanOrEqual(48)
          expect(measured.height).toBeGreaterThanOrEqual(40)
          expect(measured.color).toBe(measured.status)
          expect(measured.centre).toBeLessThanOrEqual(1)
        })
      }
    })
  }
}
