/**
 * TWO FILE FIELDS SIDE BY SIDE KEEP THEIR PREVIEWS AT ONE HEIGHT (FileInput): a wide logo and a square symbol are drawn
 * in a preview box of the same height, whatever the image's ratio, so the buttons under them stay in line. Measured in
 * the real built app: both boxes are laid out in the browser, the heights compared, and the two boxes top and bottom.
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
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

// A wide logo, 240 x 40 (shorter than the 48px the preview allows), and a square symbol, 60 x 60 (scaled down to 48px): without one height the boxes
// are 64px and 72px tall and the buttons under them are 8px apart.
const WIDE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAPAAAAAoCAIAAABPWuCHAAAAiklEQVR4nO3SUQkAIBTAwJfLbFa2gyUEYRxcgH1s9jqQMd8L4CFDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphiblAirOZBRLFeciAAAAAElFTkSuQmCC', 'base64')
const SQUARE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAIAAAC1nk4lAAAAUklEQVR4nO3OAQkAIBAAMXOZzcp2MIb3MFiArbPvOOv7QDpMWlo6QFpaOkBaWjpAWlo6QFpaOkBaWjpAWlo6QFpaOkBaWjpAWlo6QFpaOmBk+gFjwwWKdfTPLgAAAABJRU5ErkJggg==', 'base64')

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'file-form': widget('Form', 'file-form', { buttonConfig: { primary: { label: 'Save' } }, items: [{ resourceRefId: 'file-logo' }, { resourceRefId: 'file-symbol' }], layout: 'vertical', submitPost: { path: '/fixture', responses: [{ result: { status: 'success', title: 'Sent' }, when: { status: [202] } }] } }, [ref('file-logo', 'fileinputs', 'file-logo'), ref('file-symbol', 'fileinputs', 'file-symbol')]),
  'file-logo': widget('FileInput', 'file-logo', { accept: ['image/png'], label: 'Logo', name: 'logo', preview: 'image' }),
  'file-symbol': widget('FileInput', 'file-symbol', { accept: ['image/png'], label: 'Symbol', name: 'symbol', preview: 'image' }),
  'open-form': widget('Button', 'open-form', { actions: { openDrawer: [{ id: 'logo', resourceRefId: 'file-form', title: 'Logo', type: 'openDrawer' }] }, clickActionId: 'logo', label: 'Logo', type: 'primary' }, [ref('file-form', 'forms', 'file-form')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['buttons'], items: [{ resourceRefId: 'open-form' }], vertical: true }, [ref('open-form', 'buttons', 'open-form')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

test.describe('FileInput previews have one height', () => {
  test('a wide image and a square image are drawn in boxes of the same height', async ({ page }) => {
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
    await page.getByRole('button', { name: 'Logo' }).click()
    const body = page.locator('.ant-drawer-body')
    const choosers = body.getByRole('button', { name: /choose/i })
    await expect(choosers).toHaveCount(2)
    const choose = async (index: number, file: typeof WIDE) => {
      const chooser = page.waitForEvent('filechooser')
      await choosers.nth(index).click()
      await (await chooser).setFiles({ buffer: file, mimeType: 'image/png', name: `image-${index}.png` })
    }
    await choose(0, WIDE)
    await choose(1, SQUARE)
    const previews = body.locator('[class*="preview"]')
    await expect(previews).toHaveCount(2)
    const boxes = await previews.evaluateAll((elements) => elements.map((element) => {
      const { height, width } = element.getBoundingClientRect()
      return { height, width }
    }))
    // the widths differ (the image decides them); the heights do not
    expect(boxes[0].width).toBeGreaterThan(boxes[1].width)
    expect(boxes[0].height).toBeGreaterThan(0)
    expect(Math.abs(boxes[0].height - boxes[1].height)).toBeLessThan(0.5)
  })
})
