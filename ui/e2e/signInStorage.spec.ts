/**
 * What the browser keeps of a sign-in, in a real browser against the built app: the listed fields only. The answer used here
 * carries fields the portal does not know; after every way of signing in none of them may be in localStorage, sessionStorage,
 * IndexedDB or Cache Storage.
 *
 * With `E2E_OLD_DIST` (a build of the previous release), the last test checks that it reads the stored sign-in.
 * Every backend is mocked with `context.route`; nothing leaves the machine.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const PORTAL = `http://localhost:${PORT}`
const IDP = 'https://idp.test'
const OLD_DIST = process.env.E2E_OLD_DIST ?? ''

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=paragraphs&apiVersion=${api}&name=orders&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
  orders: widget('Paragraph', 'orders', { text: 'The orders page' }),
}

const MARKER = 'MARKER-'
const unlisted = { list: [{ value: `${MARKER}NESTED` }], nested: { deeper: `${MARKER}NESTED` } }
const BOB = { accessToken: 'bob-token', groups: [], previousLogin: '2026-12-25T10:00:00Z', user: { avatarURL: '', displayName: 'Bob Builder', username: 'bob' } }
const ANSWER = { ...BOB, newField: `${MARKER}EXTRA`, unlisted, user: { ...BOB.user, other: `${MARKER}NESTED` } }

interface World {
  /** The session the page opened with has run out until somebody signs in. */
  refused: boolean
  /** The first provider sign-in asks for a second factor. */
  secondFactor: boolean
  signedIn: string[]
  /** authn answers with the listed fields only. */
  bare: boolean
}
const newWorld = (over: Partial<World> = {}): World => ({ bare: false, refused: false, secondFactor: false, signedIn: [], ...over })

const mock = async (page: Page, world: World, strategies: ('basic' | 'ldap' | 'oidc')[]) => {
  const context = page.context()
  const answer = (way: string) => {
    world.signedIn.push(way)
    world.refused = false
    return JSON.stringify(world.bare ? BOB : ANSWER)
  }
  await context.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${PORTAL}/sp` },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await context.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (world.refused) {
      return route.fulfill({ body: JSON.stringify({ code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }), contentType: 'application/json', status: 401 })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  const oidc = {
    extensions: {
      authCodeURL: `${IDP}/auth?client_id=portal&response_type=code&redirect_uri=${encodeURIComponent(`${PORTAL}/auth?kind=oidc`)}&state=x`,
      redirectURL: `${PORTAL}/auth?kind=oidc`,
      secondFactorAuthCodeURL: `${IDP}/auth?acr_values=gold&client_id=portal&response_type=code&redirect_uri=${encodeURIComponent(`${PORTAL}/auth?kind=oidc`)}&state=x`,
    },
    graphics: { backgroundColor: '#fff', displayName: 'Stub IdP', icon: 'fa-user', textColor: '#000' },
    kind: 'oidc',
    name: 'stub',
    path: '/oidc/login',
  }
  const all = { basic: { kind: 'basic', name: 'basic', path: '/basic/login' }, ldap: { kind: 'ldap', name: 'directory', path: '/ldap/login' }, oidc }
  await context.route('**/sp/authn/strategies', (route) => route.fulfill({ body: JSON.stringify(strategies.map((kind) => all[kind])), contentType: 'application/json' }))
  await context.route('**/sp/authn/basic/login**', (route) => route.fulfill({ body: answer('basic'), contentType: 'application/json' }))
  await context.route('**/sp/authn/ldap/login**', (route) => route.fulfill({ body: answer('ldap'), contentType: 'application/json' }))
  let providerCalls = 0
  await context.route('**/sp/authn/oidc/login**', (route) => {
    providerCalls += 1
    if (world.secondFactor && providerCalls === 1) {
      return route.fulfill({ body: JSON.stringify({ code: 403, details: { causes: [{ message: 'a second factor is required', reason: 'SecondFactorRequired' }] }, kind: 'Status', reason: 'Forbidden', status: 'Failure' }), contentType: 'application/json', status: 403 })
    }
    return route.fulfill({ body: answer('oidc'), contentType: 'application/json' })
  })
  await context.route(`${IDP}/auth**`, (route) => {
    const url = new URL(route.request().url())
    const back = new URL(`${PORTAL}/auth`)
    back.searchParams.set('kind', 'oidc')
    back.searchParams.set('code', 'the-code')
    back.searchParams.set('state', url.searchParams.get('state') ?? '')
    return route.fulfill({ headers: { location: back.toString() }, status: 302 })
  })
}

/** Every place this site can keep something, as one text. */
const everythingKept = (page: Page): Promise<string> => page.evaluate(async () => {
  const kept: unknown[] = [{ ...localStorage }, { ...sessionStorage }]
  const settled = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
    request.onsuccess = () => { resolve(request.result) }
    request.onerror = () => { reject(new Error('IndexedDB read failed')) }
  })
  const databases = (await indexedDB.databases()).flatMap(({ name }) => (name ? [name] : []))
  kept.push(...await Promise.all(databases.map(async (name) => {
    const db = await settled(indexedDB.open(name))
    const rows = await Promise.all(Array.from(db.objectStoreNames).map((store) => settled(db.transaction(store).objectStore(store).getAll())))
    db.close()
    return rows
  })))
  kept.push(...await Promise.all((await caches.keys()).map(async (name) => {
    const cache = await caches.open(name)
    return Promise.all((await cache.keys()).map(async (request) => [request.url, await (await cache.match(request))?.text()]))
  })))
  return JSON.stringify(kept)
})

const ACCOUNT = { name: /^BB\b/ }
const signedInWithNothingMore = async (page: Page) => {
  await expect(page.getByRole('button', ACCOUNT)).toBeVisible()
  const kept = await everythingKept(page)
  expect(kept).toContain('bob-token')
  expect(kept).not.toContain(MARKER)
  expect(Object.keys(await page.evaluate(() => JSON.parse(localStorage.getItem('K_user') ?? '{}') as object))).not.toContain('unlisted')
}

const typeAndSubmit = async (page: Page) => {
  await page.getByLabel('Username').fill('bob')
  await page.getByLabel('Password').fill('pw')
  await page.getByRole('button', { name: /sign in/i }).click()
}

/** A sign-in of an earlier version in storage, put there once. */
const seed = async (page: Page, value: unknown) => {
  await page.goto('/logout')
  await page.waitForURL('**/login')
  await page.evaluate((session) => { localStorage.setItem('K_user', JSON.stringify(session)) }, value)
}

test.describe('every way of signing in', () => {
  for (const way of ['basic', 'ldap'] as const) {
    test(`${way === 'basic' ? 'name and password' : 'LDAP'}`, async ({ page }) => {
      const world = newWorld()
      await mock(page, world, [way])
      await page.goto('/login')
      await typeAndSubmit(page)
      await signedInWithNothingMore(page)
      expect(world.signedIn).toEqual([way])
    })
  }

  test('Keycloak', async ({ page }) => {
    await mock(page, newWorld(), ['oidc'])
    await page.goto('/login')
    await page.getByRole('button', { name: 'Stub IdP' }).click()
    await signedInWithNothingMore(page)
  })

  test('second factor', async ({ page }) => {
    await mock(page, newWorld({ secondFactor: true }), ['oidc'])
    await page.goto('/login')
    await page.getByRole('button', { name: 'Stub IdP' }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await signedInWithNothingMore(page)
  })

  test('the session-expired window, with a password', async ({ page }) => {
    const world = newWorld()
    await mock(page, world, ['basic'])
    await seed(page, BOB)
    world.refused = true
    await page.goto('/')
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Password').fill('pw')
    await dialog.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await signedInWithNothingMore(page)
  })

  test('the session-expired window, with the provider', async ({ page }) => {
    const world = newWorld()
    await mock(page, world, ['oidc'])
    await seed(page, BOB)
    world.refused = true
    await page.goto('/')
    const opened = page.waitForEvent('popup')
    await page.getByRole('dialog').getByRole('button', { name: 'Stub IdP' }).click()
    await opened
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await signedInWithNothingMore(page)
  })

  test('an answer with the listed fields only: everything works', async ({ page }) => {
    await mock(page, newWorld({ bare: true }), ['basic'])
    await page.goto('/login')
    await typeAndSubmit(page)
    await signedInWithNothingMore(page)
    await expect(page.getByText('The orders page')).toBeVisible()
  })
})

test.describe('a sign-in stored by an earlier version', () => {
  test('is trimmed at the first load, the person stays signed in', async ({ page }) => {
    await mock(page, newWorld(), ['basic'])
    await seed(page, ANSWER)
    expect(await everythingKept(page)).toContain(`${MARKER}NESTED`)
    await page.goto('/')
    await expect(page.getByText('The orders page')).toBeVisible()
    await signedInWithNothingMore(page)
  })
})

const TYPES: Record<string, string> = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }

test.describe('the way back', () => {
  test.skip(OLD_DIST === '', 'set E2E_OLD_DIST to a build of the previous release')

  test('the previous release reads the stored sign-in, with one tab of each', async ({ context, page }) => {
    await mock(page, newWorld(), ['basic'])
    await page.goto('/login')
    await typeAndSubmit(page)
    await signedInWithNothingMore(page)

    const old = await context.newPage()
    // This tab is served the previous release's files, on the same address, so it reads the same storage.
    await old.route(`${PORTAL}/**`, (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname.startsWith('/sp/') || pathname.startsWith('/config/')) { return route.fallback() }
      const asked = join(OLD_DIST, pathname)
      const file = existsSync(asked) && statSync(asked).isFile() ? asked : join(OLD_DIST, 'index.html')
      return route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' })
    })
    await old.goto('/')
    await expect(old.getByText('The orders page')).toBeVisible()
    await expect(old.getByRole('button', ACCOUNT)).toBeVisible()
    await expect(old).toHaveURL(`${PORTAL}/`)
    await page.reload()
    await signedInWithNothingMore(page)
  })
})
