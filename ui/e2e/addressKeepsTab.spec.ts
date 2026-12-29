/**
 * The open tab survives the controls. The Tabs write `?tab=` with `history.replaceState`, behind the router, so a Select, a
 * Segmented or a search box that wrote its own parameter from the router's earlier copy of the address dropped it and the
 * page jumped back to its first tab. Each control is used on the second tab and the address and the tab must stay.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const fixtures: Record<string, unknown> = {
  act: widget('Button', 'act', { actions: { rest: [{ id: 'go', requireConfirmation: false, resourceRefId: 'thing', type: 'rest' }] }, clickActionId: 'go', label: 'Act on it' }, [{ ...ref('thing', 'configmaps', 'thing'), verb: 'POST' }]),
  ctl: widget('Flex', 'ctl', { allowedResources: ['selects', 'segmenteds', 'inputs', 'buttons'], items: [{ resourceRefId: 'kind' }, { resourceRefId: 'view' }, { resourceRefId: 'find' }, { resourceRefId: 'act' }] }, [ref('kind', 'selects', 'kind'), ref('view', 'segmenteds', 'view'), ref('find', 'inputs', 'find'), ref('act', 'buttons', 'act')]),
  find: widget('Input', 'find', { name: 'find', placeholder: 'Find a thing', queryParam: 'q' }),
  kind: widget('Select', 'kind', { label: 'Kind', name: 'kind', options: [{ label: 'Web', value: 'web' }, { label: 'Db', value: 'db' }], placeholder: 'Any kind', prefix: 'Kind', queryParam: 'kind' }),
  p1: widget('Paragraph', 'p1', { text: 'The first tab' }),
  'page-tabs': widget('Tabs', 'page-tabs', {
    allowedResources: ['paragraphs', 'flexes'],
    items: [{ key: 'first', label: 'First', resourceRefId: 'p1' }, { key: 'controls', label: 'Controls', resourceRefId: 'ctl' }],
  }, [ref('p1', 'paragraphs', 'p1'), ref('ctl', 'flexes', 'ctl')]),
  view: widget('Segmented', 'view', { fallback: 'day', options: [{ label: 'Day', value: 'day' }, { label: 'Month', value: 'month' }], queryParam: 'view' }),
}

// The signed-in portal, for what a public page cannot do at all: write. The same tabs as a routed page: what the
// shell's own layout holds is chrome, which reads nothing from the address.
const signedInShell: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider')]),
  nav: widget('Menu', 'nav', { items: [{ label: 'Things', order: 1, path: '/tabs', resourceRefId: 'page' }] }, [ref('page', 'tabs', 'page-tabs')]),
  sider: widget('Flex', 'sider', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'nav')]),
}
const NAV = `/call?resource=menus&apiVersion=${api}&name=nav&namespace=krateo-public`

const open = async (page: Page, { signedIn = false } = {}) => {
  if (signedIn) {
    await page.addInitScript(() => { window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } })) })
  }
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, ...(signedIn ? { NAV } : {}), SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    if (route.request().method() === 'POST') { return route.fulfill({ body: JSON.stringify({ metadata: { name: 'thing' } }), contentType: 'application/json', status: 201 }) }
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const body = (signedIn ? signedInShell[name] : undefined) ?? fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(signedIn ? '/tabs' : '/public/tabs')
  await page.getByRole('tab', { name: 'Controls' }).click()
  await expect(page.getByPlaceholder('Find a thing')).toBeVisible()
  await expect.poll(() => new URL(page.url()).searchParams.get('tab')).toBe('controls')
}
const query = (page: Page) => new URL(page.url()).searchParams
const stillOnControls = async (page: Page) => {
  await expect(page.getByRole('tab', { name: 'Controls' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByPlaceholder('Find a thing')).toBeVisible()
  expect(query(page).get('tab')).toBe('controls')
}

test.use({ viewport: { height: 600, width: 1000 } })

test('a Select keeps the open tab', async ({ page }) => {
  await open(page)
  await page.locator('.ant-select').filter({ hasText: 'Kind' }).first()
    .click()
  await page.locator('.ant-select-item-option').filter({ hasText: 'Db' }).click()
  await expect.poll(() => query(page).get('kind')).toBe('db')
  await stillOnControls(page)
})

test('a Segmented keeps the open tab, and the Select choice made before', async ({ page }) => {
  await open(page)
  await page.locator('.ant-select').filter({ hasText: 'Kind' }).first()
    .click()
  await page.locator('.ant-select-item-option').filter({ hasText: 'Web' }).click()
  await expect.poll(() => query(page).get('kind')).toBe('web')
  await page.getByText('Month', { exact: true }).click()
  await expect.poll(() => query(page).get('view')).toBe('month')
  await stillOnControls(page)
  expect(query(page).get('kind')).toBe('web')
})

test('a search box keeps the open tab and the other parameters', async ({ page }) => {
  await open(page)
  await page.getByText('Month', { exact: true }).click()
  await expect.poll(() => query(page).get('view')).toBe('month')
  await page.getByPlaceholder('Find a thing').fill('abc')
  await page.getByPlaceholder('Find a thing').press('Enter')
  await expect.poll(() => query(page).get('q')).toBe('abc')
  await stillOnControls(page)
  expect(query(page).get('view')).toBe('month')
})

test('Back and Forward return to the right state, the tab kept', async ({ page }) => {
  await open(page)
  await page.getByText('Month', { exact: true }).click()
  await expect.poll(() => query(page).get('view')).toBe('month')
  await page.goBack()
  await expect.poll(() => query(page).get('view')).toBe(null)
  expect(query(page).get('tab')).toBe('controls')
  await page.goForward()
  await expect.poll(() => query(page).get('view')).toBe('month')
  expect(query(page).get('tab')).toBe('controls')
})

test('text typed in a filter box stays, with the caret, when another filter changes', async ({ page }) => {
  await open(page)
  const box = page.getByPlaceholder('Find a thing')
  await box.fill('abc')
  // The box is read again under the new address: wait for that answer, then for the page to draw it.
  const reread = page.waitForResponse((response) => response.url().includes('name=find') && decodeURIComponent(response.url()).includes('month'))
  await page.getByText('Month', { exact: true }).click()
  await reread
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(box).toHaveValue('abc')
})

/** Holds back every read made for `view=month` until `answer` is called. */
const holdMonth = async (page: Page, status = 200) => {
  let answer: () => void = () => undefined
  const held = new Promise<void>((resolve) => { answer = resolve })
  await page.route((url) => url.pathname.startsWith('/sp/call') && decodeURIComponent(url.search).includes('"view":"month"'), async (route) => {
    await held
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    await route.fulfill({ body: JSON.stringify(status === 200 ? body : { message: 'refused' }), contentType: 'application/json', status })
  })
  return () => { answer() }
}

test('while the new answer is read the old one is busy and dimmed, writes nothing, and the box takes typing', async ({ page }) => {
  await open(page, { signedIn: true })
  const writes: string[] = []
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.url().includes('/sp/')) { writes.push(request.url()) }
  })
  const answer = await holdMonth(page)
  await page.getByText('Month', { exact: true }).click()
  const button = page.getByRole('button', { name: 'Act on it' })
  await expect(page.locator('[aria-busy="true"]').filter({ has: button })).not.toHaveCount(0)
  // Opacity is set on what the busy wrapper holds, and is not inherited: asked of that element.
  // Busy wrappers nest, one per widget: the innermost is the button's own and is the one dimmed; the ones that only
  // hold widgets are not, or the boxes in them would be dimmed too.
  const busy = page.locator('[aria-busy="true"]').filter({ has: button })
  await expect(busy.last().locator('> *')).toHaveCSS('opacity', '0.55')
  await expect(busy.first().locator('> *').first()).toHaveCSS('opacity', '1')
  await expect(button).toHaveCSS('pointer-events', 'none')
  // The keyboard reaches it all the same: the action itself must refuse.
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const box = page.getByPlaceholder('Find a thing')
  await box.click()
  await page.keyboard.type('typed meanwhile')
  answer()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(box).toHaveValue('typed meanwhile')
  await expect(box).toBeFocused()
  expect(writes).toEqual([])
  // With its new answer the same button does write.
  await button.click()
  await page.getByRole('dialog').locator('.ant-btn-primary').click()
  // Once, to the object. (The portal also writes its audit record of it, which is not the widget's write.)
  await expect.poll(() => writes.filter((url) => url.includes('resource=configmaps')).length).toBe(1)
})

test('a new read that is refused takes the old content away', async ({ page }) => {
  await open(page)
  const answer = await holdMonth(page, 403)
  await page.getByText('Month', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Act on it' })).toBeVisible()
  answer()
  await expect(page.getByRole('button', { name: 'Act on it' })).toHaveCount(0)
})
