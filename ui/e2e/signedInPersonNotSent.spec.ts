/**
 * The signed-in person's name and username are in no address of a signed-in page, and two people on one tab stay apart although the
 * addresses (and so the keys everything is held under) are now the same for both.
 *
 * Every backend is mocked with `page.route`; nothing leaves the machine. Each answer says whose it is, by the credential of its read.
 */
import { type BrowserContext, chromium, expect, type Page, type Request, test } from '@playwright/test'

const PORTAL = `http://localhost:${process.env.E2E_PORT ?? '4174'}`
const SP = `${PORTAL}/sp`
const api = 'widgets.templates.krateo.io/v1beta1'
const call = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: call(resource, name), payload: {}, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const session = (username: string, displayName: string) => ({ accessToken: `token-of-${username}`, groups: [], user: { avatarURL: '', displayName, username } })
const ADA = session('zq-ada', 'Zqada Lovelace')
/** Ada again, after a sign-out: another token, the same person. */
const ADA_AGAIN = { ...ADA, accessToken: `${ADA.accessToken}-again` }
const BOB = session('zq-bob', 'Zqbob Builder')
const PAGES = ['one', 'table', 'access'] as const
const PATHS = { access: '/people/{username}', one: '/one', table: '/table' }

/** The portal as one person reads it: every text and row names them. */
const portalOf = (owner: string): Record<string, unknown> => ({
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  greeting: widget('Paragraph', 'greeting', { text: 'Hello {displayName}' }),
  late: widget('Paragraph', 'late', { text: `Late part of ${owner}` }),
  notes: widget('Paragraph', 'notes', { text: `Notes of ${owner}` }),
  'page-access': widget('Flex', 'page-access', { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'notes' }], vertical: true }, [ref('notes', 'paragraphs', 'notes')]),
  'page-one': widget('Flex', 'page-one', { allowedResources: ['paragraphs'], items: ['greeting', 'notes', 'late'].map((id) => ({ resourceRefId: id })), vertical: true }, ['greeting', 'notes', 'late'].map((id) => ref(id, 'paragraphs', id))),
  'page-table': widget('Flex', 'page-table', { allowedResources: ['tables'], items: [{ resourceRefId: 'rows' }], vertical: true }, [ref('rows', 'tables', 'rows')]),
  rows: widget('Table', 'rows', { columns: [{ title: 'Row', valueKey: 'row' }], dataSource: [[{ kind: 'jsonSchemaType', stringValue: `Row of ${owner}`, type: 'string', valueKey: 'row' }]] }),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: PAGES.map((name, order) => ({ label: name, order: order + 1, path: PATHS[name], resourceRefId: name })) }, PAGES.map((name) => ref(name, 'flexes', `page-${name}`))),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
})

interface World {
  /** Whoever the sign-in answers. */
  signsIn: typeof ADA
  /** Ada's token has run out: her reads of `notes` answer 401. */
  adaEnded: boolean
  /** Tokens whose session is over: every read with one of them answers 401. */
  ended: string[]
  /** While set, Ada's read of `late` waits for it. */
  late?: Promise<void>
  lateAnswered: number
  /** While set, the page itself (the document) waits for it when it is loaded again. */
  documentHeld?: Promise<void>
  /** Whose credential each read of `notes` carried. */
  notesReadBy: string[]
}

const EXPIRED = { code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }

const mock = async (context: BrowserContext, world: World) => {
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => ({ body: JSON.stringify(body), contentType: 'application/json', headers, status })
  await context.route('**/config/config.json', (route) => route.fulfill(json({
    api: { AUTHN_API_BASE_URL: `${SP}/authn`, EVENTS_API_BASE_URL: `${SP}/events`, EVENTS_PUSH_API_BASE_URL: `${SP}/events`, INIT: call('layouts', 'app-shell'), SNOWPLOW_API_BASE_URL: SP, USER_LOCALE },
    params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
  })))
  await context.route('**/sp/**', async (route) => {
    const request = route.request()
    const { pathname, searchParams } = new URL(request.url())
    const token = request.headers().authorization ?? ''
    if (pathname.endsWith('/strategies')) { return route.fulfill(json([{ kind: 'basic', name: 'basic', path: '/basic/login' }])) }
    if (pathname.endsWith('/basic/login')) { return route.fulfill(json(world.signsIn)) }
    if (pathname.endsWith('/authn/logout')) { return route.fulfill(json({ ended: true })) }
    // An old server: the live updates fall back to the address, the one place where a subscription could name somebody.
    if (pathname.endsWith('/refreshes')) { return request.method() === 'POST' ? route.fulfill(json({}, 404)) : route.fulfill({ body: ': up\n\n', contentType: 'text/event-stream' }) }
    if (pathname.endsWith('/export')) { return route.fulfill({ body: 'row\nx\n', contentType: 'text/csv', headers: { 'content-disposition': 'attachment; filename="rows.csv"' } }) }
    if (!/\/call(\/read)?$/.test(pathname)) { return route.fulfill(json({ message: 'not found' }, 404)) }
    const name = searchParams.get('name') ?? ''
    const isAda = token.startsWith(`Bearer ${ADA.accessToken}`)
    const isOver = world.ended.includes(token.replace('Bearer ', ''))
    if (isOver) { return route.fulfill(json(EXPIRED, 401)) }
    if (name === 'user-locale') { return route.fulfill(json({ status: { available: true, cmName: 'person-settings', namespace: 'krateo-system', orgDefault: '', personal: 'en', state: 'ready' } })) }
    if (name === 'notes') {
      world.notesReadBy.push(token.replace('Bearer token-of-', ''))
      if (isAda && world.adaEnded) { return route.fulfill(json(EXPIRED, 401)) }
    }
    if (name === 'late' && isAda && world.late) {
      await world.late
      world.lateAnswered += 1
    }
    const body = portalOf(isAda ? 'ADA' : 'BOB')[name]
    // Aborted meanwhile (the page went away): nobody is there to answer.
    await route.fulfill(json(body ?? { message: 'not found' }, body ? 200 : 404, { 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': `key-${name}` })).catch(() => undefined)
  })
  await context.route((url) => url.origin === PORTAL && ['/', '/one', '/login'].includes(url.pathname), async (route) => {
    if (route.request().resourceType() === 'document' && world.documentHeld) { await world.documentHeld }
    await route.fallback()
  })
}
const world = (over: Partial<World> = {}): World => ({ adaEnded: false, ended: [], lateAnswered: 0, notesReadBy: [], signsIn: ADA, ...over })

/** What the recorder below says the moment Bob is the one signed in. */
const BOB_IS_IN = 'BOB IS IN'

/** Everything drawn while Bob is the one signed in, kept outside the page so that a load loses none of it. */
const drawnForBob = async (page: Page): Promise<Set<string>> => {
  const seen = new Set<string>()
  const note = (line: string) => { seen.add(line.trim()) }
  await page.exposeFunction('drawn', (text: string) => { text.split('\n').forEach(note) })
  await page.addInitScript(() => {
    // The text on the screen: none while the whole document is transparent, which `innerText` alone does not know.
    const onScreen = () => (!document.body || getComputedStyle(document.documentElement).opacity === '0' ? '' : document.body.innerText)
    const look = () => {
      const isBob = (localStorage.getItem('K_user') ?? '').includes('zq-bob')
      // The document Ada was looking at is on its way out: what counts there is what is ADDED once Bob is in, not what she had on the screen.
      const host = window as unknown as { before?: Set<string>; drawn: (value: string) => void }
      const lines = onScreen().split('\n')
      const added = lines.filter((line) => !host.before?.has(line))
      if (isBob) {
        host.drawn(['BOB IS IN', ...added].join('\n'))
      } else {
        host.before = new Set(lines)
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
    // A page the browser put back counts in full: nothing on it is "on its way out".
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted) { return }
      // What can be read on it at this moment is what the browser draws first, before any script of the page had its say. Kept in the browser,
      // at once: the page may be on its way out again before the next look, and even before the call below is heard.
      localStorage.setItem('e2e-put-back', onScreen())
      const host = window as unknown as { before?: Set<string>; drawn: (value: string) => void }
      host.before = new Set()
      host.drawn('PUT BACK')
    })
  })
  return seen
}
const ofAda = (seen: Set<string>) => [...seen].filter((line) => /ADA|Zqada/.test(line))

/** Whether the browser really put a page back whole, and did not load it again like any other. */
const wasPutBack = (page: Page) => page.evaluate(() => localStorage.getItem('e2e-put-back') !== null)
/** The texts that could be read on it as it was put back; nothing when none was. */
const readAsPutBack = (page: Page) => page.evaluate(() => localStorage.getItem('e2e-put-back') ?? '')
/** The browser's own reasons for not keeping it, for the message of a failure. */
const whyNot = (page: Page) => page.evaluate(() => JSON.stringify((performance.getEntriesByType('navigation')[0] as unknown as { notRestoredReasons?: unknown }).notRestoredReasons ?? null))

const signInAt = async (page: Page, username: string) => {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill('pw')
  await page.getByRole('button', { name: /^sign in$/i }).click()
}

const signOut = async (page: Page) => {
  // The one in the header: the rail's own is there too, for a narrow window.
  await page.getByRole('banner').getByRole('button', { name: /account menu/i }).click()
  await page.getByRole('button', { exact: true, name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/login/)
}

/** A page left while a file of its own is still on the way (the icons come last) is not kept: wait until none has arrived for a second. */
const allArrived = async (page: Page) => {
  const arrived = () => page.evaluate(() => performance.getEntriesByType('resource').filter(({ name }) => name.includes('/assets/')).length)
  for (let before = -1, now = await arrived(); now !== before;) {
    before = now
    // eslint-disable-next-line no-await-in-loop -- one look after the other
    await page.waitForTimeout(1000)
    // eslint-disable-next-line no-await-in-loop -- as above
    now = await arrived()
  }
}

/**
 * Ada opens /table, goes on to /one by a full load (so /table is a document of its own, which the browser may keep) and signs out there: the
 * sign-out takes the place of the page it is pressed on. Answers where /table is in the tab's history.
 */
const adaLeavesTableBehind = async (page: Page): Promise<number> => {
  await page.goto('/login')
  await signInAt(page, 'zq-ada')
  await expect(page.getByText('Notes of ADA')).toBeVisible()
  await page.goto('/table')
  await expect(page.getByText('Row of ADA')).toBeVisible()
  await allArrived(page)
  const at = await page.evaluate(() => window.history.length)
  await page.goto('/one')
  await expect(page.getByText('Notes of ADA')).toBeVisible()
  await signOut(page)
  return at
}
/** Back to that page in one jump, as from the list behind the browser's Back button: step by step, the start page would lead on to /one again. */
const backToTable = async (page: Page, at: number) => {
  await page.evaluate((entry) => { window.history.go(entry - window.history.length) }, at).catch(() => undefined)
  await expect(page).toHaveURL(/\/table$/)
}

/** A browser that keeps a page whole when it is left. The usual one here, the small headless build, never does; the full one does once Playwright's own switch is off. */
const launchKeepingPages = () => chromium.launch({ channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache'] })

test.describe('two people on one tab', () => {
  test('A signs out, B signs in: B reads everything as B and sees nothing of A, at no moment', async ({ page }) => {
    const portal = world()
    await mock(page.context(), portal)
    const seen = await drawnForBob(page)
    await page.goto('/login')
    await signInAt(page, 'zq-ada')
    await expect(page.getByText('Notes of ADA')).toBeVisible()
    await expect(page.getByText('Hello Zqada Lovelace')).toBeVisible()
    await signOut(page)
    Object.assign(portal, { signsIn: BOB })
    await signInAt(page, 'zq-bob')
    await expect(page.getByText('Notes of BOB')).toBeVisible()
    await expect(page.getByText('Late part of BOB')).toBeVisible()
    await expect(page.getByText('Hello Zqbob Builder')).toBeVisible()
    expect(portal.notesReadBy.at(-1)).toBe('zq-bob')
    expect(seen.has('Notes of BOB'), 'the recorder saw the page').toBe(true)
    expect(ofAda(seen)).toEqual([])
  })

  for (const keepsPages of [false, true]) {
    test(`after A signs out and B signs in, the browser's Back shows nothing of A (${keepsPages ? 'a browser that keeps pages whole' : 'every page loaded again'})`, async ({ browser: usual }) => {
      const browser = keepsPages ? await launchKeepingPages() : usual
      const context = await browser.newContext({ baseURL: PORTAL, locale: 'en-US' })
      const page = await context.newPage()
      const portal = world()
      await mock(context, portal)
      const seen = await drawnForBob(page)
      const at = await adaLeavesTableBehind(page)
      Object.assign(portal, { signsIn: BOB })
      await signInAt(page, 'zq-bob')
      await expect(page.getByText('Notes of BOB')).toBeVisible()
      await backToTable(page, at)
      await expect(page.getByText('Row of BOB')).toBeVisible()
      // Without this the case that keeps pages could pass by loading every page again, like its twin.
      expect(await wasPutBack(page), `the browser put the page back whole (its reasons if not: ${await whyNot(page)})`).toBe(keepsPages)
      expect(await readAsPutBack(page), 'the page as the browser put it back').not.toMatch(/ADA|Zqada/)
      expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/ADA|Zqada/)
      expect(seen.has('Row of BOB'), 'the recorder saw the page').toBe(true)
      expect(ofAda(seen)).toEqual([])
      await context.close()
      if (keepsPages) { await browser.close() }
    })
  }

  test('the same person signs out and in again: a page the browser put back goes on with the new sign-in', async () => {
    const browser = await launchKeepingPages()
    const context = await browser.newContext({ baseURL: PORTAL, locale: 'en-US' })
    const page = await context.newPage()
    const portal = world()
    await mock(context, portal)
    await drawnForBob(page)
    const at = await adaLeavesTableBehind(page)
    Object.assign(portal, { ended: [ADA.accessToken], signsIn: ADA_AGAIN })
    await signInAt(page, 'zq-ada')
    await expect(page.getByText('Notes of ADA')).toBeVisible()
    await backToTable(page, at)
    await expect(page.getByText('Row of ADA')).toBeVisible()
    expect(await wasPutBack(page), `the browser put the page back whole (its reasons if not: ${await whyNot(page)})`).toBe(true)
    // The next read of that page is what would carry the ended sign-in.
    const readBefore = portal.notesReadBy.length
    await page.getByRole('menuitem', { name: 'one' }).click()
    await expect(page.getByText('Notes of ADA')).toBeVisible()
    await expect.poll(() => portal.notesReadBy.length).toBeGreaterThan(readBefore)
    expect(portal.notesReadBy.slice(readBefore)).toEqual(portal.notesReadBy.slice(readBefore).map(() => 'zq-ada-again'))
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await context.close()
    await browser.close()
  })

  test("A's session ends, B signs in, and an answer to A's read arrives after that: nothing of A is drawn", async ({ page }) => {
    let answerLate = () => undefined as void
    let releaseDocument = () => undefined as void
    const portal = world({ late: new Promise<void>((resolve) => { answerLate = resolve }) })
    await mock(page.context(), portal)
    const seen = await drawnForBob(page)
    await page.goto('/login')
    Object.assign(portal, { adaEnded: true })
    await signInAt(page, 'zq-ada')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    Object.assign(portal, { signsIn: BOB })
    // The page is loaded again for B; held, so that A's answer finds the old document still running, with B already signed in.
    Object.assign(portal, { documentHeld: new Promise<void>((resolve) => { releaseDocument = resolve }) })
    await dialog.getByLabel('Password').fill('pw')
    // Pressed from inside the page, and B's arrival told by the page: a click or a question from here waits for the load that is being held.
    await dialog.getByRole('button', { name: /sign in/i }).evaluate((button: HTMLButtonElement) => {
      const press = () => { button.click() }
      setTimeout(press, 0)
    })
    await expect.poll(() => seen.has(BOB_IS_IN), { message: 'B is the one signed in' }).toBe(true)
    answerLate()
    await expect.poll(() => portal.lateAnswered, { message: "A's answer went out after B signed in" }).toBeGreaterThan(0)
    await new Promise((resolve) => { setTimeout(resolve, 1000) })
    expect(ofAda(seen)).toEqual([])
    releaseDocument()
    await expect(page.getByText('Notes of BOB')).toBeVisible()
    await expect(page.getByText('Late part of BOB')).toBeVisible()
    await expect(page.getByText('Hello Zqbob Builder')).toBeVisible()
    expect(seen.has('Notes of BOB'), 'the recorder saw the page').toBe(true)
    expect(ofAda(seen)).toEqual([])
  })
})

/** An address as a person could read it: percent-decoded, and with what a live-update subscription carries in base64. */
const readable = (address: string): string => {
  const url = new URL(address)
  const sub = url.searchParams.get('sub')
  let plain = address
  try { plain = decodeURIComponent(address.replaceAll('+', ' ')) } catch { /* as it is */ }
  return `${plain} ${sub ? Buffer.from(sub, 'base64url').toString('utf8') : ''}`
}

test('no address of a signed-in page carries the name or the username: pages, live updates, an export, the language', async ({ page }) => {
  const portal = world()
  await mock(page.context(), portal)
  const requests: Request[] = []
  page.context().on('request', (request) => { requests.push(request) })
  await page.goto('/login')
  await signInAt(page, 'zq-ada')
  await expect(page.getByText('Notes of ADA')).toBeVisible()
  await page.goto('/one?q=zqcontrolword')
  await expect(page.getByText('Late part of ADA')).toBeVisible()
  await page.goto('/people/zq-subject')
  await expect(page.getByText('Notes of ADA')).toBeVisible()
  await page.goto('/table?q=zqcontrolword')
  await expect(page.getByText('Row of ADA')).toBeVisible()
  await page.getByRole('button', { name: 'Export' }).first().click()
  await page.getByText(/^CSV$/).click()
  const to = (path: RegExp) => requests.filter((request) => path.test(new URL(request.url()).pathname))
  await expect.poll(() => to(/\/sp\/export$/).length).toBeGreaterThan(0)
  const subscribed = () => to(/\/sp\/refreshes$/).filter((request) => request.method() === 'GET').map((request) => readable(request.url()))
  await expect.poll(() => subscribed().join(' ')).toContain('zqcontrolword')

  const addresses = requests.map((request) => `${readable(request.url())} ${readable(request.headers().referer ?? PORTAL)}`)
  // The controls: a word of the page's own address is found where the person's would be, and so is the person the page is about.
  expect(to(/\/sp\/call$/).filter((request) => readable(request.url()).includes('"q":"zqcontrolword"')).length).toBeGreaterThan(1)
  expect(to(/\/sp\/call$/).some((request) => readable(request.url()).includes('"username":"zq-subject"'))).toBe(true)
  expect(addresses.filter((address) => /zq-ada|Zqada|Lovelace/i.test(address))).toEqual([])
  // The language is the person's own: asked with the username in the body, the one read that needs it.
  const [language] = to(/\/sp\/call\/read$/)
  expect(language.postDataJSON()).toEqual({ extras: { username: 'zq-ada' } })
})

test('before the sign-in and on a public page the language is not read with the username: nobody is signed in, the browser decides', async ({ page }) => {
  await mock(page.context(), world())
  const reads: string[] = []
  const all: string[] = []
  page.context().on('request', (request) => {
    all.push(request.url())
    if (new URL(request.url()).pathname.endsWith('/call/read') || request.url().includes('user-locale')) { reads.push(request.url()) }
  })
  await page.goto('/login')
  await expect(page.getByLabel('Username')).toBeVisible()
  await page.goto('/public/request-access')
  await expect.poll(() => all.some((url) => url.includes('/sp/call')), { message: 'the public page read something' }).toBe(true)
  await page.waitForTimeout(1000)
  expect(reads).toEqual([])
  // The control: the same recorder sees the read once somebody is signed in.
  await page.goto('/login')
  await signInAt(page, 'zq-ada')
  await expect(page.getByText('Notes of ADA')).toBeVisible()
  expect(reads.length).toBeGreaterThan(0)
})
