/**
 * An inline Form (`layout: inline`) is as wide as its fields. Its fields' wrapper used to be a size
 * container, which takes no width from its content: next to a sibling in a content-sized Flex the wrapper
 * collapsed to 0px and the label and the control went with it, leaving an empty box. jsdom lays nothing
 * out and a CSS-reading test only sees the rule, so this opens the built app in a browser and measures:
 * the fields' wrapper has a width, and the label and the input are on screen, at desktop and at phone width.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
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

const schema = JSON.stringify({
  properties: { count: { description: 'How many to keep', maximum: 20, minimum: 0, title: 'Count', type: 'integer' } },
  required: ['count'],
  type: 'object',
})

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'inline-form': widget('Form', 'inline-form', { buttonConfig: { primary: { label: 'Apply' } }, initialValues: { count: 2 }, layout: 'inline', stringSchema: schema, submitPost: { path: '/apply', responses: [{ result: { status: 'success', title: 'Done' }, when: { status: [200] } }] } }),
  // a horizontal Flex: each child is sized to its content, which is where the wrapper collapsed
  'page-new': widget('Flex', 'page-new', { allowedResources: ['buttons', 'forms'], items: [{ resourceRefId: 'inline-form' }, { resourceRefId: 'side-button' }] }, [ref('inline-form', 'forms', 'inline-form'), ref('side-button', 'buttons', 'side-button')]),
  'side-button': widget('Button', 'side-button', { clickActionId: 'none', label: 'Restart', type: 'default' }),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

const open = async (page: Page) => {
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
  await expect(page.locator('form.ant-form-inline')).toBeVisible()
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1440, 390]) {
    test.describe(`${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { height: 900, width } })

      test('an inline form beside a sibling keeps a fields wrapper with a width, a label and an input on screen', async ({ page }) => {
        await open(page)
        const form = page.locator('form.ant-form-inline')
        const fields = form.locator('[class*="secFields"]')
        const wrapper = (await fields.boundingBox())!
        expect(wrapper.width).toBeGreaterThan(0)
        const label = form.getByText('Count', { exact: false }).first()
        await expect(label).toBeVisible()
        expect((await label.boundingBox())!.width).toBeGreaterThan(0)
        const input = form.getByRole('spinbutton')
        await expect(input).toBeVisible()
        expect((await input.boundingBox())!.width).toBeGreaterThan(0)
        // nothing the form draws is outside the form
        const box = (await form.boundingBox())!
        expect(wrapper.x + wrapper.width).toBeLessThanOrEqual(box.x + box.width + 1)
      })

      test('its buttons sit with the fields: on the form\'s left edge, in the flow, on the page background', async ({ page }) => {
        await open(page)
        const form = page.locator('form.ant-form-inline')
        const formBox = (await form.boundingBox())!
        const apply = page.getByRole('button', { name: 'Apply' })
        await expect(apply).toBeVisible()
        const bar = apply.locator('xpath=ancestor::*[contains(@class,"extra")][1]')
        const styles = await bar.evaluate((node) => {
          const css = getComputedStyle(node)
          return { background: css.backgroundColor, border: css.borderTopWidth, position: css.position, shadow: css.boxShadow }
        })
        expect(styles.position).toBe('static')
        expect(styles.background).toBe('rgba(0, 0, 0, 0)')
        expect(styles.border).toBe('0px')
        expect(styles.shadow).toBe('none')
        // the bar starts where the form (and so its fields) starts, and the label is on that edge too
        const barBox = (await bar.boundingBox())!
        expect(Math.abs(barBox.x - formBox.x)).toBeLessThanOrEqual(1)
        const applyBox = (await apply.boundingBox())!
        const reset = (await page.getByRole('button', { name: 'Reset' }).boundingBox())!
        expect(Math.abs(Math.min(applyBox.x, reset.x) - formBox.x)).toBeLessThanOrEqual(1)
        const label = (await form.getByText('Count', { exact: false }).first().boundingBox())!
        expect(Math.abs(label.x - formBox.x)).toBeLessThanOrEqual(1)
      })
    })
  }
}
