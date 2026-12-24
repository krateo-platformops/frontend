/**
 * The sections rail follows the FORM's width, not the screen's: a form with sections in a narrow page
 * column (a span-10 Col at 1280 is about 480px) drops the rail for the sections select, as a phone does,
 * and keeps it where the rail and a usable field column both fit. The threshold is 540px
 * (Form.module.css, `@container rail`): rail 210 + gap 32 + card border 2 + padding 64 + the field's inset 34
 * + the narrowest input the form accepts, 198.
 *
 * The screen stays 1280 wide; the form's container is narrowed with a style on the form itself.
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine. The form is the
 * public request-access page's (a Form needs no session there).
 *
 * A form in a ~390px column (the tag-governance page's) reads cleanly: select, full-width options.
 * In a drawer a flat form sits on the drawer's content edge (the Form's `data-inside-drawer`); the
 * drawer itself is not mounted here, so the attribute is set on the form the way Drawer.tsx does.
 *
 * `FORM_SHOTS=<dir>` also saves screenshots, light and dark, at 390, 480 and 1000, and the drawer edge.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-public`, payload: {}, verb: 'GET' })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const stringSchema = JSON.stringify({
  title: 'New tag policy',
  type: 'object',
  required: ['name', 'ruleType', 'kinds'],
  properties: {
    name: { type: 'string', title: 'Name', description: 'Policy name (suffix appended to tag-policy-)' },
    ruleType: { type: 'string', title: 'Rule type', enum: ['required-tags', 'allowed-values', 'naming-pattern'] },
    action: { type: 'string', title: 'Action', enum: ['Audit', 'Enforce'], default: 'Audit' },
    kinds: { type: 'array', title: 'Match kinds', items: { type: 'string' } },
    scope: { type: 'object', title: 'Scope', properties: { namespaces: { type: 'string', title: 'Namespaces' } } },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
/** A form with two short fields and no sections: the flat form a drawer holds. */
const flatSchema = JSON.stringify({
  title: 'Fix tag',
  type: 'object',
  required: ['key', 'value'],
  properties: { key: { type: 'string', title: 'Tag key' }, value: { type: 'string', title: 'Tag value' } },
})
/* eslint-enable sort-keys/sort-keys-fix */
let current = stringSchema
let brand = false

const fixtures: Record<string, unknown> = {
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'request-access-card' }], vertical: true }, [ref('request-access-card', 'cards', 'request-access-card')]),
  'request-access': widget('Form', 'request-access', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    layout: 'vertical',
    get stringSchema() { return current },
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Sent' }, when: { status: [202] } }] },
    title: 'New tag policy',
  }),
  'request-access-card': widget('Card', 'request-access-card', { allowedResources: ['forms'], get brand() { return brand || undefined }, items: [{ resourceRefId: 'request-access' }], variant: 'outlined' }, [ref('request-access', 'forms', 'request-access')]),
}

/** The form's container is `width` wide (the form's own max-width), the screen stays as it is. */
const open = async (page: Page, width: number, schema = stringSchema, branded = false) => {
  current = schema
  brand = branded
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, PUBLIC_POST_PATHS: '/request-access/api/v1/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/request-access')
  await page.addStyleTag({ content: `[class*="formFramed"], [class*="signInForm"] { max-width: ${width}px !important; }` })
  await expect(page.locator(schema === stringSchema ? '[data-form-section]' : '[id$="__key"]').first()).toBeVisible()
  if (schema === stringSchema) { await expect.poll(async () => (await page.locator('[class*="formFramed"], [class*="signInForm"]').first().boundingBox())?.width).toBe(width) }
}

const shot = async (page: Page, name: string) => {
  if (process.env.FORM_SHOTS) { await page.screenshot({ fullPage: false, path: `${process.env.FORM_SHOTS}/${name}.png` }) }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme, viewport: { height: 900, width: 1280 } })

    test('a form 480px wide has no rail: a sections select, and a field column that is not squeezed', async ({ page }) => {
      await open(page, 480)
      await shot(page, `rail-${scheme}-480`)
      await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden()
      await expect(page.getByRole('combobox', { name: 'Sections' })).toBeVisible()
      const name = await page.locator('[id$="__name"]').boundingBox()
      expect(name?.width).toBeGreaterThanOrEqual(198)
      // Nothing is wider than the form: no horizontal scroll inside it.
      expect(await page.locator('[class*="formFramed"]').evaluate((form) => form.scrollWidth <= form.clientWidth)).toBe(true)
    })

    test('a form in a 390px column: select, and every field and option fits without clipping', async ({ page }) => {
      await open(page, 390)
      await shot(page, `rail-${scheme}-390`)
      await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden()
      await expect(page.getByRole('combobox', { name: 'Sections' })).toBeVisible()
      const form = page.locator('[class*="formFramed"]')
      expect(await form.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
      // Every control sits inside the form, and the name input is not a sliver.
      const box = (await form.boundingBox())!
      const edges = await page.locator('[class*="formFramed"] input:visible, [class*="formFramed"] [role="radio"]:visible').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().right))
      expect(edges.length).toBeGreaterThan(0)
      for (const right of edges) { expect(right).toBeLessThanOrEqual(box.x + box.width + 0.5) }
      expect((await page.locator('[id$="__name"]').boundingBox())!.width).toBeGreaterThanOrEqual(198)
    })

    test('a flat form aligns on the content edge, on a page as in a drawer', async ({ page }) => {
      await open(page, 600, flatSchema)
      const edge = async () => {
        const form = (await page.locator('[data-inside-drawer]').first().boundingBox())!
        const input = (await page.locator('[id$="__key"]').boundingBox())!
        return input.x - form.x
      }
      const onPage = await edge()
      await page.locator('[data-inside-drawer]').first().evaluate((node) => node.setAttribute('data-inside-drawer', 'true'))
      const inDrawer = await edge()
      await shot(page, `drawer-edge-${scheme}`)
      // the 2px connector border and the 12px inset step left on a page as in a drawer, so being in a drawer
      // moves nothing further, and the input is no longer 14px in from the form's own edge (it was: 8 + 14 = 22)
      expect(inDrawer).toBe(onPage)
      expect(onPage).toBeLessThan(14)
    })

    test('a sectioned form in the sign-in card (brand frame) collapses its rail in a narrow container too', async ({ page }) => {
      await page.setViewportSize({ height: 900, width: 1280 })
      await open(page, 480, stringSchema, true)
      const form = page.locator('[data-form-section]').first().locator('xpath=ancestor::*[contains(@class,"signInForm")][1]')
      await expect(form).toBeVisible()
      await shot(page, `rail-${scheme}-brand-frame`)
      await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden()
      await expect(page.getByRole('combobox', { name: 'Sections' })).toBeVisible()
      expect(await form.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
    })

    test('a form 1000px wide keeps the rail', async ({ page }) => {
      await open(page, 1000)
      await shot(page, `rail-${scheme}-1000`)
      await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
      await expect(page.getByRole('combobox', { name: 'Sections' })).toBeHidden()
      await expect(page.locator('[data-outline-progress]')).toHaveCount(0)
    })

    test('the threshold is 540px: a container of 539 drops the rail, one of 540 keeps it', async ({ page }) => {
      await open(page, 539)
      await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden()
      await page.addStyleTag({ content: '[class*="formFramed"] { max-width: 540px !important; }' })
      await expect.poll(async () => (await page.locator('[class*="formFramed"]').boundingBox())?.width).toBe(540)
      await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
    })

    test('at 540 the field column is as wide as the threshold assumes', async ({ page }) => {
      await open(page, 540)
      const name = await page.locator('[id$="__name"]').boundingBox()
      // 540 - rail 210 - gap 32 - card border 2 - padding 64 - field inset 34 = 198: the narrowest input the form accepts.
      expect(Math.round(name?.width ?? 0)).toBe(198)
    })
  })
}
