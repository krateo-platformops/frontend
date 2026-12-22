/**
 * The Review step of a form (mockup screen 08): configure, Review, Edit back to a section, Review
 * again, send. The review stays on screen while it is sent, with the primary button busy.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine. The form is the
 * public request-access page's (a Form needs no session there), with `reviewBeforeSubmit` and the
 * allow-listed post, whose answer is held back so the sending state can be looked at.
 *
 * `FORM_SHOTS=<dir>` also saves screenshots, light and dark, at 1280 and 400 wide.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const stringSchema = JSON.stringify({
  title: 'postgres-cluster',
  type: 'object',
  required: ['name', 'namespace', 'storage'],
  properties: {
    name: { type: 'string', title: 'Name' },
    namespace: { type: 'string', title: 'Namespace' },
    instances: { type: 'integer', title: 'Instances' },
    strategy: { type: 'string', title: 'Primary update strategy', default: 'unsupervised' },
    pdb: { type: 'boolean', title: 'Enable PDB', default: true },
    image: { type: 'string', title: 'Image name' },
    description: { type: 'string', title: 'Description' },
    storage: {
      type: 'object',
      title: 'Storage and resources',
      required: ['size'],
      properties: {
        size: { type: 'string', title: 'Storage size' },
        resources: {
          type: 'object',
          title: 'Resources',
          properties: {
            requests: { type: 'object', title: 'requests', properties: { cpu: { type: 'string', title: 'CPU' }, memory: { type: 'string', title: 'Memory' } } },
            limits: { type: 'object', title: 'limits', properties: { cpu: { type: 'string', title: 'CPU', default: '500m' }, memory: { type: 'string', title: 'Memory', default: '512Mi' } } },
          },
        },
      },
    },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'request-access-card' }], vertical: true }, [ref('request-access-card', 'cards', 'request-access-card')]),
  'request-access': widget('Form', 'request-access', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    initialValues: { instances: 3, name: 'orders-db', namespace: 'team-payments', storage: { resources: { limits: { cpu: '500m', memory: '512Mi' }, requests: { cpu: '500m', memory: '1Gi' } }, size: '20Gi' } },
    layout: 'vertical',
    reviewBeforeSubmit: true,
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Request sent' }, when: { status: [202] } }] },
    title: 'New composition',
  }),
  'request-access-card': widget('Card', 'request-access-card', { allowedResources: ['forms'], items: [{ resourceRefId: 'request-access' }], variant: 'outlined' }, [ref('request-access', 'forms', 'request-access')]),
}

const posted: unknown[] = []

const open = async (page: Page) => {
  posted.length = 0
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
  // The post's answer is held until the test lets it go.
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/request-access/api/v1/requests', async (route) => {
    posted.push(route.request().postDataJSON())
    await held
    await route.fulfill({ body: '{}', contentType: 'application/json', status: 202 })
  })
  await page.goto('/public/request-access')
  await expect(page.getByLabel(/^Name \*/)).toBeVisible()
  return release
}

const shot = async (page: Page, name: string) => {
  if (process.env.FORM_SHOTS) { await page.screenshot({ fullPage: false, path: `${process.env.FORM_SHOTS}/${name}.png` }) }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 400]) {
    test.describe(`${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { height: width === 400 ? 900 : 1000, width } })

      test('configure, review, edit a section, review again, and send with the review kept on screen', async ({ page }) => {
        const release = await open(page)
        await shot(page, `configure-${scheme}-${width}`)

        // Configure -> Review: what will happen to what, grouped as the form is.
        await page.getByRole('button', { name: 'Review →' }).click()
        const title = page.getByRole('heading', { level: 3, name: 'Create orders-db in team-payments' })
        await expect(title).toBeVisible()
        await expect(title).toBeFocused()
        // the eyebrow names what is reviewed; the step is already said by the stepper and the title
        await expect(page.locator('[class*="reviewEyebrow"]')).toHaveText('postgres-cluster')
        await expect(page.getByText('This is what will be sent. Values marked default were left as they were.')).toBeVisible()
        const storage = page.getByRole('region', { name: 'Storage and resources' })
        await expect(storage.getByText('Resources · requests')).toBeVisible()
        await expect(storage.getByText('Resources · limits')).toBeVisible()
        await expect(page.getByRole('region', { name: 'General' }).getByRole('button', { name: '2 fields not set' })).toBeVisible()
        await expect(page.locator('[data-form-review-counts]')).toHaveText('6 values you set · 4 defaults')
        await shot(page, `review-${scheme}-${width}`)

        // Defaults can be hidden, and come back.
        await page.getByText('Hide defaults', { exact: true }).click()
        await expect(storage.getByText('Resources · limits')).toHaveCount(0)
        await shot(page, `review-hidden-defaults-${scheme}-${width}`)
        await page.getByText('Show defaults', { exact: true }).click()

        // Edit: back at that section, focus on its first field; change a value and review again.
        await page.getByRole('button', { name: 'Edit Storage and resources' }).click()
        await expect(page.getByLabel(/^Storage size/)).toBeFocused()
        await expect(page.getByLabel(/^Storage size/)).toBeVisible()
        await shot(page, `edit-${scheme}-${width}`)
        await page.getByLabel(/^Storage size/).fill('50Gi')
        await page.getByRole('button', { name: 'Review →' }).click()
        await expect(page.getByRole('region', { name: 'Storage and resources' }).getByText('50Gi')).toBeVisible()

        // Send: the review stays, the primary button goes busy, and nothing can be changed under it.
        await page.getByRole('button', { name: 'Create' }).click()
        await expect.poll(() => posted.length).toBe(1)
        await expect(page.getByRole('button', { name: /Creating…/ })).toBeVisible()
        await expect(title).toBeVisible()
        await expect(page.getByRole('region', { name: 'Storage and resources' }).getByText('50Gi')).toBeVisible()
        await expect(page.getByRole('button', { name: '← Back to edit' })).toBeDisabled()
        await page.waitForTimeout(300)
        await shot(page, `sending-${scheme}-${width}`)
        expect(posted[0]).toMatchObject({ name: 'orders-db', namespace: 'team-payments', storage: { size: '50Gi' } })

        release()
        await expect(page.getByText('Request sent')).toBeVisible()
      })
    })
  }
}
