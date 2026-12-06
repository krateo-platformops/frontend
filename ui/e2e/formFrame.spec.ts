/**
 * The form's frame (mockup screen 01): every section on one scroll, an outline beside it that says each
 * section's state, "Name and location" with name and namespace side by side, loose fields in "General",
 * labels humanised from keys, and the keys only with "Show keys".
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine. The form is the
 * public request-access page's (a Form needs no session there) with `fieldLayout` pairing CPU beside
 * memory. That page is anonymous, and an anonymous form never shows schema keys, so it has no "Show
 * keys" checkbox: that one is covered in jsdom (Form.frame.test.tsx).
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
  required: ['name', 'namespace', 'database', 'storage'],
  properties: {
    name: { type: 'string', description: 'Lowercase letters, digits and dashes.' },
    namespace: { type: 'string', enum: ['team-payments', 'team-search'], description: 'Only namespaces you can create in.' },
    instances: { type: 'integer', default: 3, description: 'Number of PostgreSQL instances in the cluster.' },
    imageName: { type: 'string', description: 'Container image name (tag or digest) for PostgreSQL.' },
    description: { type: 'string', description: 'Description of this PostgreSQL cluster.' },
    primaryUpdateStrategy: { type: 'string', enum: ['unsupervised', 'supervised'], default: 'unsupervised', description: 'Deployment strategy for upgrading the primary server during rolling updates.' },
    enablePDB: { type: 'boolean', default: true, description: 'Manage PodDisruptionBudget resources within the cluster.' },
    enableSuperuserAccess: { type: 'boolean', description: 'Enable superuser access and automatic SuperuserSecret management.' },
    database: { type: 'object', title: 'Database', required: ['dbName'], properties: { dbName: { type: 'string', description: 'Name of the database to create.' }, owner: { type: 'string', description: 'Role that owns the database.' } } },
    storage: { type: 'object', title: 'Storage', required: ['size'], properties: { size: { type: 'string', description: 'Size of the volume.' }, storageClass: { type: 'string', description: 'Storage class of the volume.' } } },
    resources: { type: 'object', title: 'Resources', properties: { cpu: { type: 'string', description: 'CPU request.' }, memory: { type: 'string', description: 'Memory request.' }, cpuLimit: { type: 'string', description: 'CPU limit.' }, memoryLimit: { type: 'string', description: 'Memory limit.' } } },
    postgresql: { type: 'object', title: 'PostgreSQL', properties: { max_connections: { type: 'integer', description: 'Maximum number of connections.' } } },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'request-access-card' }], vertical: true }, [ref('request-access-card', 'cards', 'request-access-card')]),
  'request-access': widget('Form', 'request-access', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    fieldLayout: [{ fields: ['resources.cpu', 'resources.memory'] }, { fields: ['resources.cpuLimit', 'resources.memoryLimit'] }],
    initialValues: { name: 'orders-db', namespace: 'team-payments' },
    layout: 'vertical',
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Request sent' }, when: { status: [202] } }] },
    title: 'PostgreSQL Cluster (CloudNativePG)',
  }),
  'request-access-card': widget('Card', 'request-access-card', { allowedResources: ['forms'], items: [{ resourceRefId: 'request-access' }], variant: 'outlined' }, [ref('request-access', 'forms', 'request-access')]),
}

const card = (page: Page, title: string) => page.locator('[data-form-section]').filter({ has: page.getByRole('heading', { exact: true, level: 4, name: title }) })

const open = async (page: Page) => {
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
  await expect(card(page, 'Name and location')).toBeVisible()
}

const shot = async (page: Page, name: string) => {
  if (process.env.FORM_SHOTS) { await page.screenshot({ fullPage: false, path: `${process.env.FORM_SHOTS}/${name}.png` }) }
}

const box = async (locator: ReturnType<Page['locator']>) => {
  const found = await locator.boundingBox()
  if (!found) { throw new Error('not on screen') }
  return found
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 400]) {
    test.describe(`${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { height: width === 400 ? 900 : 1000, width } })

      test('every section on one scroll, the outline saying where each stands, name beside namespace, CPU beside memory', async ({ page }) => {
        await open(page)
        await shot(page, `frame-${scheme}-${width}`)

        // One scroll: every section is on the page, in the order the schema gives, and none is hidden.
        const titles = await page.locator('[data-form-section] h4').allTextContents()
        expect(titles).toEqual(['Name and location', 'General', 'Database', 'Storage', 'Resources', 'PostgreSQL'])
        await expect(card(page, 'Resources')).toBeAttached()

        // The outline: state per section, and the progress under it.
        const outline = page.getByRole('navigation', { name: 'Sections' })
        await expect(outline.getByRole('button', { name: /^Name and location/ })).toHaveAttribute('data-outline-state', 'done')
        await expect(outline.getByRole('button', { name: /^Database/ })).toContainText('1 left')
        await expect(outline.getByRole('button', { name: /^Storage/ })).toContainText('1 left')
        await expect(outline.getByRole('button', { name: /^Resources/ })).toHaveAttribute('data-outline-state', 'plain')
        await expect(outline.getByRole('button', { name: /^Name and location/ })).toHaveAttribute('aria-current', 'true')
        if (width > 575) { await expect(outline.locator('[data-outline-progress]')).toHaveText('2 of 4 required filled') }

        // Labels are humanised from keys; keys are not shown.
        await expect(page.getByText('Enable PDB', { exact: true })).toBeVisible()
        await expect(page.getByText('Primary update strategy', { exact: true })).toBeVisible()
        await expect(page.locator('[class*="fieldKey"]')).toHaveCount(0)

        // Pairing: name beside namespace and instances beside image name on a wide form, stacked on a phone.
        const name = await box(page.locator('#name'))
        const namespace = await box(page.locator('#namespace'))
        const cpu = await box(page.locator('#resources_cpu'))
        const memory = await box(page.locator('#resources_memory'))
        const description = await box(page.locator('#description'))
        const instances = await box(page.locator('#instances'))
        const image = await box(page.locator('#imageName'))
        if (width > 575) {
          expect(Math.abs(name.y - namespace.y)).toBeLessThan(2)
          expect(namespace.x).toBeGreaterThan(name.x + name.width)
          expect(Math.abs(cpu.y - memory.y)).toBeLessThan(2)
          expect(Math.abs(instances.y - image.y)).toBeLessThan(2)
        } else {
          expect(namespace.y).toBeGreaterThan(name.y + name.height)
          expect(memory.y).toBeGreaterThan(cpu.y + cpu.height)
        }
        // A long field is never paired.
        expect(description.width).toBeGreaterThan(Math.max(instances.width, image.width) - 2)

        // Clicking an outline item scrolls to it and marks it.
        await outline.getByRole('button', { name: /^Resources/ }).click()
        await expect(outline.getByRole('button', { name: /^Resources/ })).toHaveAttribute('aria-current', 'true')
        await expect(page.getByRole('heading', { name: 'Resources' })).toBeFocused()
        await page.waitForTimeout(900)
        await shot(page, `frame-resources-${scheme}-${width}`)

        // Typing in a section updates its state; a required field the person emptied is an error, not just left.
        await page.locator('#database_dbName').fill('orders')
        await expect(outline.getByRole('button', { name: /^Database/ })).toHaveAttribute('data-outline-state', 'done')
        await page.locator('#name').fill('')
        await expect(outline.getByRole('button', { name: /^Name and location/ })).toContainText('1 error')
      })

      test('a failed submit puts the error count on the section and scrolls to the first failing field', async ({ page }) => {
        await open(page)
        await page.getByRole('button', { name: 'Create' }).click()
        const outline = page.getByRole('navigation', { name: 'Sections' })
        await expect(outline.getByRole('button', { name: /^Database/ })).toContainText('1 error')
        await expect(outline.getByRole('button', { name: /^Storage/ })).toContainText('1 error')
        await expect(page.locator('#database_dbName')).toBeFocused()
        await expect(outline.getByRole('button', { name: /^Database/ })).toHaveAttribute('aria-current', 'true')
        await shot(page, `frame-errors-${scheme}-${width}`)
      })
    })
  }
}
