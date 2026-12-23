/**
 * THE BROWSER'S OWN FILE CONTROL IS NOT SHOWN (FileInput): only our button is. The native `<input type="file">`
 * draws "Choose File / No file chosen" if nothing hides it, so it is hidden by an inline `display: none` AND the
 * class (antd's `.ant-form input[type=file] { display: block }` outranks the class inside every Form), and this checks, in the real built app, that it takes no space and that our button still opens the
 * browser's file chooser, and that the file chosen through it is held by the Form. With `FILEINPUT_NO_INLINE=1` the
 * inline style is stripped again as it is drawn, so only the class hides the control: the same spec then shows whether
 * the class alone is enough (and prints the computed style and the matching rules if it is not). snowplow and the config are mocked with `page.route`; nothing leaves the machine.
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

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'file-field': widget('FileInput', 'file-field', { accept: ['image/png'], label: 'Logo', name: 'logo' }),
  'file-form': widget('Form', 'file-form', { buttonConfig: { primary: { label: 'Save' } }, items: [{ resourceRefId: 'file-field' }], layout: 'vertical', submitPost: { path: '/save', responses: [{ result: { status: 'success', title: 'Done' }, when: { status: [200] } }] } }, [ref('file-field', 'fileinputs', 'file-field')]),
  'open-form': widget('Button', 'open-form', { actions: { openDrawer: [{ id: 'logo', resourceRefId: 'file-form', title: 'Logo', type: 'openDrawer' }] }, clickActionId: 'logo', label: 'Logo', type: 'primary' }, [ref('file-form', 'forms', 'file-form')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['buttons'], items: [{ resourceRefId: 'open-form' }], vertical: true }, [ref('open-form', 'buttons', 'open-form')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

test.describe('FileInput hides the native control', () => {
  test('the native input takes no space and the button opens the file chooser', async ({ page }) => {
    const snowplow = `http://localhost:${PORT}/sp`
    await page.addInitScript(() => {
      window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
    })
    if (process.env.FILEINPUT_NO_INLINE) {
      // the control: strip the inline style as it is drawn, so only the class hides the input
      await page.addInitScript(() => {
        new MutationObserver(() => {
          document.querySelectorAll<HTMLElement>('input[type=file]').forEach((element) => {
            element.style.removeProperty('display')
          })
        }).observe(document, { attributes: true, childList: true, subtree: true })
      })
    }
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
    // a <button>, not the role: a file input that is drawn counts as a button too, and the control run must reach the measurement
    const choose = body.locator('button').filter({ hasText: /choose/i })
    await expect(choose).toBeVisible()
    const native = body.getByTestId('file-input')
    const seen = await native.evaluate((element) => {
      const style = getComputedStyle(element)
      const rules: string[] = []
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules)) {
            if (rule instanceof CSSStyleRule && element.matches(rule.selectorText)) { rules.push(`${rule.selectorText} { display: ${rule.style.display} }`) }
          }
        } catch { /* a cross-origin sheet */ }
      }
      return { display: style.display, height: element.getBoundingClientRect().height, inline: element.style.display, rules }
    })
    // a red run shows the computed style and the rules that match, as the diff of the expected object
    expect({ display: seen.display, height: seen.height, rules: seen.rules }).toEqual({ display: 'none', height: 0, rules: seen.rules })
    await expect(native).toBeHidden()
    // the only "No file chosen" on the page is our own hint, not the browser's
    await expect(body.getByText('No file chosen', { exact: false }).filter({ visible: true })).toHaveCount(1)
    const chooser = page.waitForEvent('filechooser')
    await choose.click()
    await (await chooser).setFiles({ buffer: PNG, mimeType: 'image/png', name: 'mark.png' })
    await expect(page.getByText(/mark\.png/)).toBeVisible()
  })
})
