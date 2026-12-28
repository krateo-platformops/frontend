/**
 * THE FORM'S ACTION BAR IS FLUSH WITH THE WINDOW, AND NOTHING IS HIDDEN UNDER IT (the Create composition
 * page, frontend 1.8.197: the bar ended 24px above the bottom of the window, the page scrolling visibly
 * in that gap, and it was narrower than the card).
 *
 * The cause: the bar is `position: sticky; bottom: 0` inside the shell's scrolling content, and a sticky
 * element stops at the edge of its scroll container's CONTENT box, so the container's 24px bottom
 * padding stayed under it. Measured here in the real built app, signed in, in the real Layout: the
 * bar's bottom edge against the window's, mid-scroll, on the Configure step and on the Review, and the
 * last row against the bar's top edge at the end of the scroll.
 *
 * Every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const TOKEN = 'SYNTHETIC-TOKEN-never-leaves'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const NAV = `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`
const ref = (id: string, resource: string, name: string) => ({
  allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET',
})
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

// Shaped like the selfservice-krateo blueprint: a Child krateo section of sub-objects that each hold
// the same leaf names (Name, Repo, Version), beside small sections of their own.
const COMPONENTS = ['authn', 'coreProvider', 'snowplow', 'eventsse', 'smithery', 'finopsDatabaseHandler', 'frontend', 'oasgenProvider']
const leaves = { name: { title: 'Name', type: 'string' }, repo: { title: 'Repo', type: 'string' }, version: { title: 'Version', type: 'string' } }
const titled = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (first) => first.toUpperCase())
const stringSchema = JSON.stringify({
  properties: {
    childAdminUser: { properties: { displayName: { title: 'Display name', type: 'string' }, password: { format: 'password', title: 'Password', type: 'string' }, username: { title: 'Username', type: 'string' } }, title: 'Child admin user', type: 'object' },
    childKrateo: { properties: { ...Object.fromEntries(COMPONENTS.map((key) => [key, { properties: leaves, title: titled(key), type: 'object' }])), watchNamespaces: { title: 'Watch namespaces', type: 'string' } }, title: 'Child krateo', type: 'object' },
    datastore: { enum: ['etcd', 'postgres'], title: 'Datastore', type: 'string' },
    etcdSnapshots: { properties: { image: { title: 'Image', type: 'string' }, keep: { title: 'Keep', type: 'string' } }, title: 'etcd snapshots', type: 'object' },
    instanceName: { title: 'Instance name', type: 'string' },
    name: { title: 'Name', type: 'string' },
    namespace: { title: 'Namespace', type: 'string' },
  },
  title: 'selfservice-krateo',
  type: 'object',
})

// Every Child krateo field set, so the Review has a row for each and is as tall as the form.
const filled = { childAdminUser: { displayName: 'Admin', username: 'admin' }, childKrateo: Object.fromEntries(COMPONENTS.map((key) => [key, { name: key, repo: `https://charts.example/${key}`, version: '1.0.0' }])), datastore: 'etcd', etcdSnapshots: { image: 'img', keep: '5' }, instanceName: 'uiprobe' }
// What a person really fills in: a few values, most of Child krateo left unset.
const partial = { childKrateo: { authn: { name: 'authn' }, coreProvider: { name: 'core-provider' }, snowplow: { repo: 'https://charts.example/snowplow', version: '1.2.3' } }, datastore: 'etcd', instanceName: 'uiprobe' }

const state = { initialValues: { ...filled, name: 'ui-review-probe', namespace: 'tenant-zz-t3probe' } as Record<string, unknown> }

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'new-card': widget('Card', 'new-card', { allowedResources: ['forms'], items: [{ resourceRefId: 'new-form' }], variant: 'outlined' }, [ref('new-form', 'forms', 'new-form')]),
  'new-form': widget('Form', 'new-form', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    get initialValues() { return state.initialValues },
    layout: 'vertical',
    reviewBeforeSubmit: true,
    stringSchema,
    submitPost: { path: '/fixture', responses: [{ result: { status: 'success', title: 'Sent' }, when: { status: [202] } }] },
  }),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['cards'], items: [{ resourceRefId: 'new-card' }], vertical: true }, [ref('new-card', 'cards', 'new-card')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

const open = async (page: Page) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.addInitScript((token) => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: token, user: { displayName: 'Ada', username: 'ada' } }))
  }, TOKEN)
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV, PUBLIC_POST_PATHS: '/fixture/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await expect(page.getByRole('button', { name: 'Review →' })).toBeVisible()
}

/** The shell's scroll container: the one the bar is sticky in. */
const scroller = (page: Page) => page.locator('[class*="_content_"]').first()
const bar = (page: Page) => page.locator('[class*="_extra_"]').first()

const scrollTo = (page: Page, where: 'end' | 'middle') => scroller(page).evaluate((node, at) => {
  const max = node.scrollHeight - node.clientHeight
  node.scrollTop = at === 'end' ? max : Math.round(max / 2)
}, where)

/**
 * Scrolled to the very end, the bar stops floating over anything and drops the padding and frame it wears while it does
 * (useBarSticks.ts: an IntersectionObserver tells it, a frame later). Where the content ends against it is measured once it has
 * settled: read before, it is the taller floating bar, and the last row reads as 9px under it.
 */
const scrollToEnd = async (page: Page) => {
  await scrollTo(page, 'end')
  await expect(bar(page)).not.toHaveClass(/extraSticks/)
}

const box = async (locator: ReturnType<typeof bar>) => {
  const found = await locator.boundingBox()
  if (!found) { throw new Error('not drawn') }
  return found
}

test.describe('the action bar, 1512x801', () => {
  test.use({ viewport: { height: 801, width: 1512 } })

  test('Configure: the bar ends at the bottom of the window mid-scroll, and the last field is clear of it at the end', async ({ page }) => {
    await open(page)
    expect((await scroller(page).evaluate((node) => node.scrollHeight - node.clientHeight)), 'the page scrolls').toBeGreaterThan(400)
    await scrollTo(page, 'middle')
    const mid = await box(bar(page))
    expect(mid.y + mid.height, 'the bar\'s bottom edge is the window\'s').toBeCloseTo(801, 0)

    await scrollToEnd(page)
    const end = await box(bar(page))
    const last = await box(page.getByLabel(/^Watch namespaces/).last())
    expect(last.y + last.height, 'the last field ends above the bar').toBeLessThanOrEqual(end.y)
  })

  test('Review: the same bar, flush, and the last section is not covered', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'Review →' }).click()
    await expect(page.getByRole('heading', { level: 3, name: 'Create ui-review-probe in tenant-zz-t3probe' })).toBeVisible()
    await scrollTo(page, 'middle')
    const mid = await box(bar(page))
    expect(mid.y + mid.height, 'the bar\'s bottom edge is the window\'s').toBeCloseTo(801, 0)

    await scrollToEnd(page)
    const end = await box(bar(page))
    const sections = page.locator('[data-review-group]')
    const last = await box(sections.last())
    expect(last.y + last.height, 'the last section ends above the bar').toBeLessThanOrEqual(end.y)
  })

  test('the bar is as wide as the form it belongs to', async ({ page }) => {
    await open(page)
    await scrollTo(page, 'middle')
    const form = await box(page.locator('[class*="_formFramed_"]').first())
    const found = await box(bar(page))
    expect(Math.round(found.x)).toBe(Math.round(form.x))
    expect(Math.round(found.width)).toBe(Math.round(form.width))
  })
})

/*
 * FORM_SHOTS=<dir>: the real component, light and dark, at 1512x801 and 390x844, for comparing with the
 * approved mockup. A form with values in one section only, so the others are folded.
 */
const SHOTS = process.env.FORM_SHOTS
for (const scheme of ['dark', 'light'] as const) {
  for (const [width, height] of [[1512, 801], [390, 844]] as const) {
    test.describe(`shots ${scheme} ${width}`, () => {
      test.skip(!SHOTS, 'screenshots only when FORM_SHOTS is set')
      test.use({ colorScheme: scheme, viewport: { height, width } })

      test('configure, review, a folded section opened', async ({ page }) => {
        state.initialValues = { ...partial, name: 'ui-review-probe', namespace: 'tenant-zz-t3probe' }
        await open(page)
        await scrollTo(page, 'middle')
        await page.screenshot({ path: `${SHOTS}/real-configure-${scheme}-${width}.png` })
        await page.getByRole('button', { name: 'Review →' }).click()
        await expect(page.getByRole('heading', { level: 3 })).toBeVisible()
        await scroller(page).evaluate((node) => { node.scrollTop = 0 })
        await page.screenshot({ path: `${SHOTS}/real-review-${scheme}-${width}.png` })
        await scrollTo(page, 'middle')
        await page.screenshot({ path: `${SHOTS}/real-review-mid-${scheme}-${width}.png` })
        await page.locator('[data-review-group="childKrateo"]').getByRole('button', { name: /not set$/ }).click()
        await scrollTo(page, 'end')
        await page.screenshot({ path: `${SHOTS}/real-review-end-${scheme}-${width}.png` })
      })
    })
  }
}
