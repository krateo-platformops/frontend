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
  description: "Fill in what this cluster needs. You'll see everything once more before it's created.",
  type: 'object',
  required: ['name', 'namespace', 'database', 'storage'],
  properties: {
    name: { type: 'string' },
    namespace: { type: 'string', enum: ['team-payments', 'team-search'] },
    instances: { type: 'integer', default: 3, minimum: 1, description: 'Number of PostgreSQL instances in the cluster.' },
    imageName: { type: 'string', description: 'Container image name (tag or digest) for PostgreSQL.' },
    description: { type: 'string', description: 'Description of this PostgreSQL cluster.' },
    primaryUpdateStrategy: { type: 'string', enum: ['unsupervised', 'supervised'], default: 'unsupervised', description: 'Deployment strategy for upgrading the primary server during rolling updates.' },
    enablePDB: { type: 'boolean', default: true, description: 'Manage PodDisruptionBudget resources within the cluster.' },
    enableSuperuserAccess: { type: 'boolean', description: 'Enable superuser access and automatic SuperuserSecret management.' },
    database: { type: 'object', title: 'Database', required: ['dbName'], properties: { dbName: { type: 'string', title: 'Database name', description: 'Name of the database to create.' }, owner: { type: 'string', description: 'Role that owns the database.' } } },
    storage: { type: 'object', title: 'Storage', required: ['size'], properties: { size: { type: 'string', title: 'Storage size', description: 'Size of the volume.' }, storageClass: { type: 'string', description: 'Storage class of the volume.' } } },
    resources: { type: 'object', title: 'Resources', properties: { cpu: { type: 'string', description: 'CPU request.' }, memory: { type: 'string', description: 'Memory request.' }, cpuLimit: { type: 'string', description: 'CPU limit.' }, memoryLimit: { type: 'string', description: 'Memory limit.' } } },
    postgresql: { type: 'object', title: 'PostgreSQL', properties: { max_connections: { type: 'integer', description: 'Maximum number of connections.' } } },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'request-access-card' }], vertical: true }, [ref('request-access-card', 'cards', 'request-access-card')]),
  'request-access': widget('Form', 'request-access', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    fieldHelp: [{ name: 'name', text: 'Lowercase letters, digits and dashes.' }, { name: 'namespace', text: 'Only namespaces you can create in.' }],
    fieldInputs: [{ name: 'imageName', placeholder: "The chart's default image" }],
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

const api = 'widgets.templates.krateo.io/v1beta1'
const authRef = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const signedIn: Record<string, unknown> = {
  ...fixtures,
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [authRef('sider', 'flexes', 'sider-content')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['forms'], items: [{ resourceRefId: 'request-access' }] }, [authRef('request-access', 'forms', 'request-access')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [authRef('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [authRef('nav', 'menus', 'sidebar-nav')]),
}

/** The same form on a signed-in page, where schema keys are allowed and "Show keys" is offered. */
const openSignedIn = async (page: Page) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, PUBLIC_POST_PATHS: '/request-access/api/v1/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = signedIn[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await expect(card(page, 'Name and location')).toBeVisible()
}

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

/** What a section's outline entry says: the rail's button on a wide screen, the phone select's option on a phone. */
const outlineEntry = async (page: Page, width: number, name: RegExp) => {
  if (width > 575) { return page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name }) }
  const select = page.getByRole('combobox', { name: 'Sections' })
  if (await select.getAttribute('aria-expanded') !== 'true') { await select.click() }
  return page.locator('.ant-select-item-option').filter({ hasText: name })
}

/** Opens the phone select, reads what each entry says, and closes it again; on a wide screen reads the rail. */
const entryState = async (page: Page, width: number, name: RegExp) => {
  const entry = await outlineEntry(page, width, name)
  const holder = width > 575 ? entry : entry.locator('[data-outline-state]')
  return { state: await holder.getAttribute('data-outline-state'), text: (await entry.textContent()) ?? '' }
}
const closeOutline = async (page: Page, width: number) => {
  if (width <= 575) { await page.keyboard.press('Escape') }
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

        // The outline: state per section. The required count is said once, on the bar.
        const outline = page.getByRole('navigation', { name: 'Sections' })
        if (width > 575) {
          await expect(outline.getByRole('button', { name: /^Name and location/ })).toHaveAttribute('aria-current', 'true')
          await expect(outline.locator('[data-outline-progress]')).toHaveCount(0)
        } else {
          // Phone: the select says where you are, and its options say where each section stands.
          await expect(page.getByRole('combobox', { name: 'Sections' })).toBeVisible()
          await expect(page.locator('[class*="secPhoneOf"]')).toHaveText('Section 1 of 6')
        }
        await expect.poll(async () => (await entryState(page, width, /^Name and location/)).state).toBe('done')
        await expect.poll(async () => (await entryState(page, width, /^Database/)).text).toContain('1 left')
        await expect.poll(async () => (await entryState(page, width, /^Storage/)).text).toContain('1 left')
        await expect.poll(async () => (await entryState(page, width, /^Resources/)).state).toBe('plain')
        await closeOutline(page, width)

        // Labels are humanised from keys; keys are not shown.
        await expect(page.getByText('Enable PDB', { exact: true })).toBeVisible()
        await expect(page.getByText('Primary update strategy', { exact: true })).toBeVisible()
        await expect(page.locator('[class*="fieldKey"]')).toHaveCount(0)

        // Pairing: name beside namespace and instances beside image name on a wide form, stacked on a phone.
        const name = await box(page.locator('[id$="__name"]'))
        const namespace = await box(page.locator('[id$="__namespace"]'))
        const cpu = await box(page.locator('[id$="__resources_cpu"]'))
        const memory = await box(page.locator('[id$="__resources_memory"]'))
        const description = await box(page.locator('[id$="__description"]'))
        const instances = await box(page.locator('[id$="__instances"]'))
        const image = await box(page.locator('[id$="__imageName"]'))
        if (width > 575) {
          // centres, not tops: the namespace is segments (screen 03), a taller box than the name's input, on the same row
          expect(Math.abs((name.y + name.height / 2) - (namespace.y + namespace.height / 2))).toBeLessThan(2)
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
        await (await outlineEntry(page, width, /^Resources/)).click()
        if (width > 575) {
          await expect(outline.getByRole('button', { name: /^Resources/ })).toHaveAttribute('aria-current', 'true')
        } else {
          await expect(page.locator('[class*="secPhoneOf"]')).toHaveText('Section 5 of 6')
        }
        await expect(page.getByRole('heading', { name: 'Resources' })).toBeFocused()
        await page.waitForTimeout(900)
        await shot(page, `frame-resources-${scheme}-${width}`)

        // Typing in a section updates its state; a required field the person emptied is an error, not just left.
        await page.locator('[id$="__database_dbName"]').fill('orders')
        await expect.poll(async () => (await entryState(page, width, /^Database/)).state).toBe('done')
        await closeOutline(page, width)
        await page.locator('[id$="__name"]').fill('')
        await expect.poll(async () => (await entryState(page, width, /^Name and location/)).text).toContain('1 error')
        await closeOutline(page, width)
      })

      test('a failed submit puts the error count on the section and scrolls to the first failing field', async ({ page }) => {
        await open(page)
        await page.getByRole('button', { name: 'Create' }).click()
        // Focus first: opening the phone select moves it.
        await expect(page.locator('[id$="__database_dbName"]')).toBeFocused()
        if (width > 575) {
          await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: /^Database/ })).toHaveAttribute('aria-current', 'true')
        } else {
          await expect(page.locator('[class*="secPhoneOf"]')).toHaveText('Section 3 of 6')
        }
        await expect.poll(async () => (await entryState(page, width, /^Database/)).text).toContain('1 error')
        await expect.poll(async () => (await entryState(page, width, /^Storage/)).text).toContain('1 error')
        await closeOutline(page, width)
        await shot(page, `frame-errors-${scheme}-${width}`)
      })
    })
  }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 400]) {
    test.describe(`signed in, ${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { height: 1000, width } })

      test('the header carries the eyebrow, the title, the subtitle and Show keys; the action bar names what is left; empty fields say what they hold', async ({ page }) => {
        await openSignedIn(page)
        const header = page.locator('[data-form-header]')
        await expect(header).toContainText('New · postgres-cluster')
        await expect(header.getByRole('heading', { name: 'PostgreSQL Cluster (CloudNativePG)' })).toBeVisible()
        await expect(header).toContainText("Fill in what this cluster needs. You'll see everything once more before it's created.")
        // The frame fills the content column (outline plus a card of about 720px): name and namespace share a row, and so do instances and image name.
        const [signedName, signedNamespace, signedInstances, signedImage] = await Promise.all(['name', 'namespace', 'instances', 'imageName'].map((id) => box(page.locator(`[id$="__${id}"]`))))
        if (width > 575) {
          // centres, not tops: see above
          expect(Math.abs((signedName.y + signedName.height / 2) - (signedNamespace.y + signedNamespace.height / 2))).toBeLessThan(2)
          expect(signedNamespace.x).toBeGreaterThan(signedName.x + signedName.width)
          expect(Math.abs(signedInstances.y - signedImage.y)).toBeLessThan(2)
          expect((await box(card(page, 'Name and location'))).width).toBeGreaterThan(640)
        } else {
        // One column on a phone.
          expect(signedNamespace.y).toBeGreaterThan(signedName.y + signedName.height)
          expect(signedImage.y).toBeGreaterThan(signedInstances.y + signedInstances.height)
        }
        const toggle = header.getByRole('checkbox', { name: 'Show keys' })
        // top right of the header: right of the title block
        const head = await box(header)
        const tool = await box(toggle)
        if (width > 575) {
          expect(tool.x).toBeGreaterThan(head.x + head.width / 2)
        } else {
          expect(tool.x + tool.width).toBeLessThanOrEqual(head.x + head.width + 1)
        }
        await expect(page.locator('[data-form-attention]')).toHaveText('2 required fields left:Database name and Storage size.')
        // Short hints sit under the input; the schema's own description stays above it.
        const name = await box(page.locator('[id$="__name"]'))
        const hint = await box(page.getByText('Lowercase letters, digits and dashes.'))
        expect(hint.y).toBeGreaterThan(name.y)
        expect((await box(page.getByText('Number of PostgreSQL instances in the cluster.'))).y).toBeLessThan((await box(page.locator('[id$="__instances"]'))).y)
        await expect(page.locator('[id$="__imageName"]')).toHaveAttribute('placeholder', "The chart's default image")
        await expect(page.locator('[id$="__description"]')).toHaveAttribute('placeholder', 'Optional')
        await expect(page.locator('[id$="__instances"]').locator('xpath=ancestor::*[contains(@class,"ant-input-number")][1]')).toContainText('min 1')
        await shot(page, `header-${scheme}-${width}`)
        await toggle.check()
        await expect(page.locator('[class*="fieldKey"]').first()).toBeVisible()
        await shot(page, `show-keys-${scheme}-${width}`)
      })
    })
  }
}
