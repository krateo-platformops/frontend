/**
 * A FIRST VISIT IN ITALIAN NEVER DRAWS ENGLISH FIRST, also when the Italian language file is slow.
 *
 * The Italian catalog is a file of its own, fetched when it is wanted (src/i18n/catalogFiles.ts). The file is held back here for two seconds,
 * with an empty cache, and every text that is VISIBLE at any moment is collected: none of it may be an English sentence that the Italian
 * catalog words differently. Three visitors: not signed in with an Italian browser, and signed in having chosen Italian, with an Italian and
 * with an English browser. Everything the page talks to is mocked with `page.route`; nothing leaves the machine.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test, type Page } from '@playwright/test'

const catalog = (language: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../src/i18n/${language}.json`), 'utf8')) as Record<string, string>
const en = catalog('en')
const it = catalog('it')
const italian = new Set(Object.values(it))
const onlyEnglish = new Set(Object.entries(en).filter(([key, text]) => text.length > 3 && it[key] !== text && !italian.has(text)).map(([, text]) => text))
const onlyItalian = new Set(Object.entries(it).filter(([key, text]) => text.length > 3 && en[key] !== text).map(([, text]) => text))

/** What stands on the screen until the program draws a text of its own (index.html, then src/startPages): in the browser's language, the only one known by then. */
const LOADING = { en: en['app.shell.start.loading'], it: it['app.shell.start.loading'] }
const isLoading = (line: string) => line === LOADING.en || line === LOADING.it

const API = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${API}&name=app-shell&namespace=krateo-system`
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: API, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const SHELL = widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'nav', width: 236 } }, [{ allowed: true, id: 'nav', path: `/call?resource=menus&apiVersion=${API}&name=nav&namespace=krateo-system`, resourceFullName: 'nav', verb: 'GET' }])
const NAV = widget('Menu', 'nav', { allowedResources: ['flexes'], items: [{ icon: 'fa-gauge', label: 'Panoramica', order: 1, path: '/panoramica' }], mode: 'inline' })

/** Every text that was visible, look after look, in two parts: while there was only the English sentence of the start, and from the first other text on. */
interface Drawn { before: string[]; from: string[] }

const drawnTexts = async (page: Page, path: string, signedIn: boolean): Promise<Drawn> => {
  const snowplow = 'http://localhost:9/sp'
  const before = new Set<string>()
  const from = new Set<string>()
  await page.exposeFunction('seenText', (text: string) => {
    const lines = text.split('\n').map((part) => part.trim()).filter(Boolean)
    const part = from.size > 0 || lines.some((line) => line !== LOADING.en) ? from : before
    for (const line of lines) { part.add(line) }
  })
  await page.addInitScript((user) => {
    const look = () => {
      const text = document.body?.innerText ?? ''
      if (text) { void (window as unknown as { seenText: (value: string) => void }).seenText(text) }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
    if (user) { localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture', groups: [], user: { displayName: 'Ada', username: 'ada' } })) }
  }, signedIn)
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route(`${snowplow}/**`, (route) => {
    const name = new URL(route.request().url()).searchParams.get('name')
    const locale = { status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: 'it', state: 'ready' } }
    const body = { 'app-shell': SHELL, nav: NAV, 'user-locale': locale }[name ?? '']

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  let asked = 0
  await page.route('**/assets/it-*.js', async (route) => {
    asked += 1
    await new Promise((resolve) => { setTimeout(resolve, 2000) })
    await route.continue()
  })

  await page.goto(path)
  await expect.poll(() => [...from].some((line) => onlyItalian.has(line) && !isLoading(line)), { message: 'an Italian text of the program is drawn', timeout: 15_000 }).toBe(true)
  expect(asked, 'the Italian file was asked for, and held back').toBeGreaterThan(0)

  return { before: [...before], from: [...from] }
}

const english = (texts: string[]) => texts.filter((line) => onlyEnglish.has(line))

/** From the first drawing to the last: nothing in English. */
const allItalian = ({ before, from }: Drawn) => {
  expect(english([...before, ...from])).toEqual([])
}

test.describe('an Italian browser', () => {
  test.use({ locale: 'it-IT' })

  test('not signed in: the sign-in page is Italian from its first text', async ({ page }) => {
    allItalian(await drawnTexts(page, '/login', false))
  })

  test('signed in, Italian chosen: Italian from the first text', async ({ page }) => {
    allItalian(await drawnTexts(page, '/profile', true))
  })
})

test.describe('an English browser', () => {
  test.use({ locale: 'en-US' })

  test('signed in, Italian chosen: nothing but the sentence before the program knows the person is drawn in English while the Italian file is on its way', async ({ page }) => {
    // That sentence may stand alone at the start (`before`); after any other text, the Italian one of the start included, it may not come back.
    const { from } = await drawnTexts(page, '/profile', true)
    expect(english(from)).toEqual([])
  })
})
