/**
 * Lists and maps without JSON (mockup screen 03), signed in: an array of objects with a few fields is a
 * grid with every row in view, strings and numbers are chips with the error on the chip, a map is
 * key/value rows with "Edit as YAML", a short choice is segments, and a boolean is a switch row that
 * says its state. A bad cell and a bad chip are counted in the action bar and "Go to next" reaches them.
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
  title: 'tenant-network',
  type: 'object',
  required: ['name', 'namespace'],
  properties: {
    name: { type: 'string' },
    namespace: { type: 'string', enum: ['team-payments', 'team-search'] },
    ingress: {
      type: 'object',
      title: 'Ingress',
      properties: {
        hosts: {
          type: 'array',
          title: 'Hosts',
          description: 'At least one host.',
          minItems: 1,
          items: {
            type: 'object',
            required: ['host'],
            properties: {
              host: { type: 'string', title: 'Host', pattern: '^[a-z0-9.-]+$' },
              path: { type: 'string', title: 'Path', default: '/' },
            },
          },
        },
      },
    },
    isolation: {
      type: 'object',
      title: 'Tenant isolation',
      description: 'Tenant-isolation NetworkPolicy for the host namespace.',
      properties: {
        podCIDRs: { type: 'array', title: 'Pod CIDRs', description: 'Cluster pod range(s).', items: { type: 'string', pattern: '^[0-9.]+/[0-9]+$' } },
        internetEgressTCPPorts: { type: 'array', title: 'Internet egress TCP ports', description: 'TCP ports tenant pods may use towards the internet.', items: { type: 'integer', minimum: 1, maximum: 65535 } },
        enablePDB: { type: 'boolean', title: 'Enable PDB', description: 'Manage PodDisruptionBudget resources.' },
      },
    },
    tags: { type: 'object', title: 'Tags', description: 'A mapping of tags to assign to all resources.', additionalProperties: { type: 'string' } },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  form: widget('Form', 'form', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    initialValues: {
      ingress: { hosts: [{ host: 'shop.example.com', path: '/' }, { host: 'api.shop.example.com', path: '/v1' }, { host: 'Admin.shop', path: '/' }] },
      isolation: { internetEgressTCPPorts: [443, 80], podCIDRs: ['10.8.0.0/14', '10.12.0.0'] },
      name: 'tenant-a',
      namespace: 'team-payments',
      tags: { 'cost-center': '4412', team: 'payments' },
    },
    layout: 'vertical',
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Request sent' }, when: { status: [202] } }] },
    title: 'Tenant network',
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

      test('lists, maps and short choices have their own controls, and their errors are counted and reachable', async ({ page }) => {
        await openSignedIn(page)
        const hosts = card(page, 'Ingress')
        const isolation = card(page, 'Tenant isolation')
        const tags = card(page, 'General')
        const status = page.locator('[data-form-attention]')

        // A grid: every row in view at once, one input per cell, no row folded away.
        await hosts.scrollIntoViewIfNeeded()
        await expect(hosts.locator('[id*="__ingress_hosts_"][id$="_host"]')).toHaveCount(3)
        for (const row of [0, 1, 2]) { await expect(hosts.locator(`[id$="__ingress_hosts_${row}_host"]`)).toBeVisible() } // eslint-disable-line no-await-in-loop -- one row at a time
        await expect(hosts.getByText('Add host')).toBeVisible()
        // The grid's list sits as close under its section title as a plain field does.
        const titleGap = async (section: typeof hosts, first: string) => (await box(section.locator(first))).y - (await box(section.getByRole('heading', { level: 4 }))).y
        expect(Math.abs((await titleGap(hosts, '[class*="fieldName"]')) - (await titleGap(tags, '[class*="fieldName"]')))).toBeLessThan(4)
        await expect(hosts.locator('[aria-expanded]')).toHaveCount(0)
        await shot(page, `grid-${scheme}-${width}`)

        // Chips: a value each, the bad one marked.
        await isolation.scrollIntoViewIfNeeded()
        await expect(isolation.locator('[data-chip-error]')).toHaveText(['10.12.0.0'])
        const chips = isolation.locator('[class*="chips"]').first().locator('.ant-tag')
        await expect(chips).toHaveText(['10.8.0.0/14', '10.12.0.0'])
        await expect(isolation.locator('[class*="chips"]').nth(1).locator('.ant-tag')).toHaveText(['443', '80'])

        // A short choice is segments; a boolean is a switch row that says its state.
        await expect(card(page, 'Name and location').locator('.ant-segmented')).toBeVisible()
        await card(page, 'Name and location').getByText('team-search').click()
        await expect(card(page, 'Name and location').locator('.ant-segmented-item-selected')).toHaveText('team-search')
        const pdb = isolation.locator('[id$="__isolation_enablePDB"]')
        await expect(isolation.getByText('Off')).toBeVisible()
        await pdb.click()
        await expect(isolation.getByText('On', { exact: true })).toBeVisible()
        const [labelBox, switchBox] = [await box(isolation.getByText('Enable PDB', { exact: true })), await box(pdb)]
        expect(switchBox.x).toBeGreaterThan(labelBox.x + labelBox.width - 1)
        await pdb.click()
        await expect(isolation.getByText('Off')).toBeVisible()

        // Create finds what is wrong: the bad cell and the bad chip, counted and named.
        await page.getByRole('button', { name: 'Create' }).click()
        await expect(status).toContainText('2 fields need attention')
        await expect(hosts.getByText('Row 3, Host: Host must match ^[a-z0-9.-]+$')).toBeVisible()
        await expect(isolation.getByText('10.12.0.0: Pod CIDRs must match ^[0-9.]+/[0-9]+$')).toBeVisible()
        await page.waitForTimeout(400)
        // The error sentence leaves the field gap before the next label (antd lays it over the field's margin).
        const gap = await page.evaluate(() => {
          const item = document.querySelector('[id$="__isolation_podCIDRs"]')?.closest('.ant-form-item') as HTMLElement
          const explain = item.querySelector('.ant-form-item-explain-error') as HTMLElement
          const next = (item.nextElementSibling as HTMLElement).querySelector('label') as HTMLElement
          return next.getBoundingClientRect().top - explain.getBoundingClientRect().bottom
        })
        expect(gap).toBeGreaterThanOrEqual(16)
        await shot(page, `errors-${scheme}-${width}`)
        // Create lands on the first bad field (the cell); Go to next goes to the bad chip, and round again.
        await expect(page.locator(':focus')).toHaveAttribute('id', /__ingress_hosts_2_host$/)
        await status.getByRole('button', { name: 'Go to next' }).click()
        await expect(page.locator(':focus')).toHaveAttribute('id', /__isolation_podCIDRs$/)
        await status.getByRole('button', { name: 'Go to next' }).click()
        await expect(page.locator(':focus')).toHaveAttribute('id', /__ingress_hosts_2_host$/)
        // Fixing both clears the count.
        await hosts.locator('[id$="__ingress_hosts_2_host"]').fill('admin.shop')
        await isolation.getByLabel('Remove 10.12.0.0').click()
        await expect(status).not.toContainText('need attention')

        // A map is rows, counted; "Edit as YAML" shows it as YAML, and bad YAML says what is wrong and keeps the value.
        await tags.scrollIntoViewIfNeeded()
        await expect(tags.getByText('2 tags')).toBeVisible()
        await expect(tags.locator('[id$="__tags"]').getByRole('textbox')).toHaveCount(4)
        await expect(tags.getByText('Edit as JSON')).toHaveCount(0)
        await tags.getByText('Edit as YAML').click()
        const yaml = tags.locator('textarea')
        await expect(yaml).toHaveValue("cost-center: '4412'\nteam: payments\n")
        await yaml.fill('team: payments\nowner: [unclosed')
        await expect(tags.locator('.ant-form-item-explain-error').first()).toContainText('This is not valid YAML. Line')
        await expect(status).toContainText('1 field needs attention')
        await page.getByRole('button', { name: 'Create' }).click()
        await expect(status).toContainText('1 field needs attention')
        // the message slides in: the picture waits for it to land
        await page.waitForTimeout(400)
        await shot(page, `yaml-error-${scheme}-${width}`)
        await yaml.fill('team: payments\nowner: ada')
        await expect(tags.locator('.ant-form-item-explain-error')).toHaveCount(0)
        await expect(status).not.toContainText('need attention')
        await tags.getByText('Edit as rows').click()
        await expect(tags.getByText('2 tags')).toBeVisible()
        await shot(page, `map-${scheme}-${width}`)

        // Nothing is wider than the screen, and each control stays inside its card.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
        for (const section of [hosts, isolation, tags]) {
          // eslint-disable-next-line no-await-in-loop -- one card at a time
          const [inner, outer] = [await box(section.locator('[class*="grid"], [class*="chips"]').first()), await box(section)]
          expect(inner.x).toBeGreaterThanOrEqual(outer.x)
          expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1)
        }
      })
    })
  }
}
