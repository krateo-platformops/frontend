/**
 * Optional settings that don't hide what's sent (mockup screen 02), signed in: an optional group folds
 * away but its folded row says what each setting is set to, a changed value stays in it marked, a group
 * whose required field is owed only once it is used is tagged, a nested object is a small heading, CPU
 * sits beside memory, and the action bar counts the settings changed from their defaults.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 * `FORM_SHOTS=<dir>` also saves screenshots, light and dark, at 1280 and 400 wide.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const stringSchema = JSON.stringify({
  title: 'postgres-cluster',
  type: 'object',
  required: ['name', 'namespace'],
  properties: {
    name: { type: 'string' },
    namespace: { type: 'string', enum: ['team-payments', 'team-search'] },
    database: {
      type: 'object',
      title: 'Database',
      description: 'Initial application database configuration via initdb.',
      required: ['dbName'],
      properties: {
        dbName: { type: 'string', title: 'Name', default: 'app', description: 'Name of the initial application database.' },
        owner: { type: 'string', title: 'Owner', description: 'Owner role of the initial application database.' },
        encoding: { type: 'string', title: 'Encoding', default: 'UTF8', description: 'Database encoding passed to initdb.' },
      },
    },
    storage: {
      type: 'object',
      title: 'Storage',
      description: 'Persistent storage configuration for PostgreSQL instances.',
      required: ['size'],
      properties: {
        size: { type: 'string', title: 'Size', description: 'PersistentVolumeClaim storage size.' },
        storageClass: { type: 'string', title: 'Storage class', description: 'StorageClass for PVCs.' },
        resize: { type: 'boolean', title: 'Resize in use volumes', default: true, description: 'Resize existing PVCs in use.' },
      },
    },
    resources: {
      type: 'object',
      title: 'Resources',
      description: 'Compute resource requests and limits for each instance pod.',
      properties: {
        requests: { type: 'object', title: 'Requests', properties: { cpu: { type: 'string', title: 'CPU' }, memory: { type: 'string', title: 'Memory' } } },
        limits: { type: 'object', title: 'Limits', properties: { cpu: { type: 'string', title: 'CPU', default: '500m' }, memory: { type: 'string', title: 'Memory', default: '512Mi' } } },
      },
    },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  form: widget('Form', 'form', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    fieldLayout: [{ fields: ['resources.requests.cpu', 'resources.requests.memory'] }, { fields: ['resources.limits.cpu', 'resources.limits.memory'] }],
    initialValues: { name: 'orders-db', namespace: 'team-payments', storage: { resize: true, size: '20Gi' } },
    layout: 'vertical',
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Request sent' }, when: { status: [202] } }] },
    title: 'PostgreSQL Cluster',
  }),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }] }, [ref('form', 'forms', 'form')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

const card = (page: Page, title: string) => page.locator('[data-form-section]').filter({ has: page.getByRole('heading', { exact: true, level: 4, name: title }) })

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
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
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

      test('the fold says what is set, a change stays in it, the group is tagged, and the bar counts the changes', async ({ page }) => {
        await openSignedIn(page)
        const database = card(page, 'Database')
        const storage = card(page, 'Storage')
        const resources = card(page, 'Resources')
        const status = page.locator('[data-form-attention]')
        await database.scrollIntoViewIfNeeded()

        // The folded row names how many settings it holds and what each is set to, defaults included.
        const dbFold = database.locator('[class*="optionalFold"]')
        await expect(dbFold).toContainText('2 optional settings')
        await expect(dbFold.locator('[class*="foldChips"] .ant-tag')).toHaveText(['Owner: not set', 'Encoding: UTF8'])
        await expect(storage.locator('[class*="optionalFold"] [class*="foldChips"] .ant-tag')).toHaveText(['Storage class: not set', 'Resize in use volumes: On'])
        // …while the fields are mounted, folded or not, so what is folded is still sent.
        await expect(database.locator('[id$="__database_encoding"]')).toBeAttached()

        // A group whose required field is owed only once it is used says so.
        await expect(database.locator('[class*="secTitleRow"]')).toContainText('Required if you use this group')
        await expect(resources.locator('[class*="secTitleRow"]')).not.toContainText('Required if you use this group')

        // A nested object is a small heading, and short siblings share a row on a wide form.
        await expect(resources.locator('h5')).toHaveText(['Requests', 'Limits'])
        const cpu = await box(resources.locator('[id$="__resources_requests_cpu"]'))
        const memory = await box(resources.locator('[id$="__resources_requests_memory"]'))
        if (width > 575) {
          expect(Math.abs(cpu.y - memory.y)).toBeLessThan(2)
          expect(memory.x).toBeGreaterThan(cpu.x + cpu.width)
        } else {
          expect(memory.y).toBeGreaterThan(cpu.y + cpu.height)
        }

        // A default says so inside its input.
        await expect(resources.locator('[id$="__resources_limits_cpu"]').locator('xpath=ancestor::span[contains(@class,"ant-input-affix-wrapper")]')).toContainText('default')

        // Everything required is in: the bar says so, and nothing is changed yet.
        await expect(status).toContainText('All required fields filled')
        await expect(status).not.toContainText('changed from')
        await shot(page, `optional-folded-${scheme}-${width}`)

        // Change a default and a switch: both stay in their row, marked, and the bar counts them.
        await dbFold.locator('.ant-collapse-header').click()
        await database.locator('[id$="__database_encoding"]').fill('LATIN1')
        await storage.locator('[class*="optionalFold"] .ant-collapse-header').click()
        await storage.locator('[id$="__storage_resize"]').click()
        await expect(dbFold.locator('[class*="foldChipChanged"]')).toHaveText('Encoding: LATIN1 · changed')
        await expect(storage.locator('[class*="foldChipChanged"]')).toHaveText('Resize in use volumes: Off · changed')
        await expect(storage.getByText('Changed · default On')).toBeVisible()
        // The tag stays inside its card, wrapping under the label when the row is narrow.
        const tag = storage.getByText('Changed · default On')
        const [tagBox, cardBox] = [await box(tag), await box(storage)]
        expect(tagBox.x).toBeGreaterThanOrEqual(cardBox.x)
        expect(tagBox.x + tagBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        // The switch, the chip and the tag say one thing: a boolean changed away from a default of true is off.
        await expect(storage.locator('[id$="__storage_resize"]')).toHaveAttribute('aria-checked', 'false')
        await expect(storage.locator('[id$="__storage_resize"]')).not.toHaveClass(/ant-switch-checked/)
        await expect(storage.locator('[id$="__storage_resize"]').locator('xpath=ancestor::div[contains(concat(" ",normalize-space(@class)," ")," ant-form-item ")][1]')).toContainText('Changed · default On')
        await page.mouse.move(0, 0)
        await page.waitForTimeout(400)
        await expect(status).toContainText('2 settings changed from their defaults')
        await expect(status.locator('[class*="changedStatus"]')).not.toHaveText(/^·/)
        await storage.scrollIntoViewIfNeeded()
        await shot(page, `optional-open-${scheme}-${width}`)

        // Folding the row again keeps the change in it.
        await dbFold.locator('.ant-collapse-header').click()
        await expect(dbFold.locator('[class*="foldChipChanged"]')).toHaveText('Encoding: LATIN1 · changed')

        // Changing it back is no change.
        // Centred first: at 400 px the sticky action bar covers the bottom of the card, and a click lands on it.
        await storage.locator('[id$="__storage_resize"]').evaluate((node) => { node.scrollIntoView({ block: 'center' }) })
        await storage.locator('[id$="__storage_resize"]').click()
        await expect(status).toContainText('1 setting changed from its default')
      })
    })
  }
}
