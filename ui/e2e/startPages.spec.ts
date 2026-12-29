/* eslint-disable max-lines -- one table of states, read and changed together */
/* eslint-disable no-await-in-loop -- one look, one width, one answer after the other: the order is what is tested */
/* eslint-disable sort-keys/sort-keys-fix -- the cases are listed by what they are, not alphabetically */
/**
 * WHAT A PERSON SEES WHILE THE PORTAL STARTS, AND WHEN IT CANNOT: never an empty page.
 *
 * The page the server sends says something by itself, before the stylesheet and the program are there; a program that does not arrive,
 * settings that cannot be read and an error while drawing each end in one page of the portal's own, with a way on. Each state is checked in
 * light and dark and in English and Italian, by what can be SEEN: a text only counts when its colour stands out from what is behind it.
 * Everything the page talks to is mocked with `page.route`; with `START_PAGE_SHOTS=<dir>` each state is also written as a PNG.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test, type Page, type Route } from '@playwright/test'

type Language = 'en' | 'it'
type Mode = 'dark' | 'light'

const catalog = (language: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../src/i18n/${language}.json`), 'utf8')) as Record<string, string>
const CATALOG = { en: catalog('en'), it: catalog('it') }

// The words are written out here on purpose: a page that is drawn before the program is there cannot take them from the catalog.
const WORDS = {
  en: {
    crash: ['This page can’t be shown', 'Something went wrong in the portal; if it happens again, tell an administrator.'],
    details: 'Details',
    loading: 'Loading the portal…',
    noProgram: ['The portal didn’t load', 'Check your connection and try again; if it keeps happening, tell an administrator.'],
    noProgramOnReturn: ['The portal didn’t load', 'Your sign-in wasn’t completed: try again to start a new one.'],
    noSettings: ['The portal’s settings couldn’t be read', 'Try again in a moment; if it keeps happening, tell an administrator.'],
    retry: 'Try again',
  },
  it: {
    crash: ['Questa pagina non può essere mostrata', 'Qualcosa è andato storto nel portale; se succede di nuovo, avvisa un amministratore.'],
    details: 'Dettagli',
    loading: 'Caricamento del portale…',
    noProgram: ['Il portale non si è caricato', 'Controlla la connessione e riprova; se continua a succedere, avvisa un amministratore.'],
    noProgramOnReturn: ['Il portale non si è caricato', 'L’accesso non è stato completato: riprova per avviarne uno nuovo.'],
    noSettings: ['Non è stato possibile leggere le impostazioni del portale', 'Riprova tra un momento; se continua a succedere, avvisa un amministratore.'],
    retry: 'Riprova',
  },
} as const

const API = 'widgets.templates.krateo.io/v1beta1'
const call = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=${API}&name=${name}&namespace=krateo-system`
const reference = (id: string, resource: string, name: string) => ({ allowed: true, id, path: call(resource, name), payload: {}, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: API, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const WIDGETS: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [reference('sider', 'flexes', 'sider-content')]),
  hello: widget('Paragraph', 'hello', { text: 'The dashboard page body' }),
  'page-dashboard': widget('Flex', 'page-dashboard', { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'hello' }] }, [reference('hello', 'paragraphs', 'hello')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'Dashboard', order: 1, path: '/dashboard', resourceRefId: 'page' }] }, [reference('page', 'flexes', 'page-dashboard')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [reference('nav', 'menus', 'sidebar-nav')]),
  'user-locale': { kind: 'RESTAction', status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: null, personal: null, state: 'ready' } },
}

const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
const TOKEN = `${encoded({ alg: 'none' })}.${encoded({ exp: 4102444800, groups: ['devs'], sub: 'ada', username: 'ada' })}.made-up`
const PERSON = { accessToken: TOKEN, data: null, groups: ['devs'], strategy: { kind: 'oidc', name: 'kc' }, user: { avatarURL: '', displayName: 'Ada L', username: 'ada' } }
const CODE = 'made-up-code-7f3a'
const RETURN = `/auth?kind=oidc&code=${CODE}&state=st-1`

const json = (body: unknown, status = 200) => ({ body: JSON.stringify(body), contentType: 'application/json', status })
type Answer = 'never' | 'refused' | ReturnType<typeof json>
const settings = (origin: string) => json({
  api: {
    AUTHN_API_BASE_URL: `${origin}/authn`,
    EVENTS_API_BASE_URL: `${origin}/events`,
    EVENTS_PUSH_API_BASE_URL: `${origin}/events`,
    INIT: call('layouts', 'app-shell'),
    NAV: call('menus', 'sidebar-nav'),
    SNOWPLOW_API_BASE_URL: `${origin}/sp`,
    USER_LOCALE: call('restactions', 'user-locale'),
  },
  params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
})
const strategy = (origin: string) => ({
  extensions: { authCodeURL: `https://idp.example/authorize?redirect_uri=${encodeURIComponent(`${origin}/auth?kind=oidc`)}`, clientID: 'krateo', redirectURL: `${origin}/auth?kind=oidc` },
  graphics: { backgroundColor: '#fff', displayName: 'Company sign-in', icon: 'key', textColor: '#000' },
  kind: 'oidc',
  name: 'kc',
  path: '/oidc/login',
})

interface Backends {
  config?: (count: number, origin: string) => Answer
  exchange?: () => Answer
  /** The language the signed-in person chose; without it the platform's own, English. */
  language?: Language
  /** How long that answer takes, in milliseconds. */
  languageAfter?: number
  shell?: () => Answer
  strategies?: (origin: string) => Answer
  /** Other widgets than the shell, by name, in place of the ones above. */
  widgets?: Record<string, () => Answer>
}

/** Everything the portal asks, answered from here; returns what was asked. */
const mock = async (page: Page, origin: string, answers: Backends = {}) => {
  const asked = { config: 0, documents: [] as string[], exchange: 0, withCode: [] as string[] }
  const give = (route: Route, answer: Answer) => {
    if (answer === 'never') { return undefined }
    return answer === 'refused' ? route.abort('connectionrefused') : route.fulfill(answer)
  }
  page.on('request', (request) => {
    if (request.isNavigationRequest()) { asked.documents.push(request.url()) }
    if (request.url().includes(CODE)) { asked.withCode.push(request.url()) }
  })
  await page.route('**/config/config.json', (route) => {
    asked.config += 1
    return give(route, answers.config?.(asked.config, origin) ?? settings(origin))
  })
  await page.route('**/config/brand.json', (route) => route.fulfill({ body: '404', status: 404 }))
  await page.route('**/authn/strategies', (route) => give(route, answers.strategies?.(origin) ?? json([strategy(origin)])))
  await page.route('**/authn/health', (route) => route.fulfill(json({ version: '0.81.0' })))
  await page.route('**/authn/oidc/**', (route) => {
    asked.exchange += 1
    return give(route, answers.exchange?.() ?? json(PERSON))
  })
  await page.route('**/events**', (route) => route.fulfill(json([])))
  await page.route('**/sp/**', async (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'app-shell' && answers.shell) { return give(route, answers.shell()) }
    if (answers.widgets?.[name]) { return give(route, answers.widgets[name]()) }
    if (name === 'user-locale' && answers.languageAfter) {
      await new Promise((resolve) => { setTimeout(resolve, answers.languageAfter) })
    }
    if (name === 'user-locale' && answers.language) { return route.fulfill(json({ kind: 'RESTAction', status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: null, personal: answers.language, state: 'ready' } })) }
    return route.fulfill(WIDGETS[name] ? json(WIDGETS[name]) : json({ code: 404, message: 'not found' }, 404))
  })
  return asked
}

/** This browser started a sign-in, so the return below is its own. */
const startedHere = (page: Page) => page.addInitScript(() => {
  if (!localStorage.getItem('test-started')) {
    localStorage.setItem('test-started', '1')
    localStorage.setItem('KrateoSL', 'st-1')
    localStorage.setItem('KrateoSLV', 'verifier')
  }
})
const signedIn = (page: Page) => page.addInitScript((user) => { localStorage.setItem('K_user', user) }, JSON.stringify(PERSON))

/** The contrast between a text and what is behind it, by the colours the browser really drew with; 0 when the text is not on the screen. */
const contrastOf = (page: Page, text: string) => page.evaluate((wanted) => {
  const numbers = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number)
  const light = (color: number[]) => color.slice(0, 3).map((part) => part / 255).map((part) => (part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
    .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0)
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement
    if (!element || !(node.textContent ?? '').replace(/\s+/g, ' ').includes(wanted)) { continue }
    const box = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    const onScreen = box.width > 0 && box.height > 0 && box.bottom > 0 && box.right > 0 && box.top < window.innerHeight && box.left < window.innerWidth
    if (!onScreen || style.visibility !== 'visible' || style.opacity === '0') { continue }
    let behind: number[] = []
    for (let up: Element | null = element; up; up = up.parentElement) {
      const color = numbers(getComputedStyle(up).backgroundColor)
      if (color.length >= 3 && (color[3] ?? 1) > 0) {
        behind = color
        break
      }
    }
    const [high, low] = [light(numbers(style.color)), light(behind.length ? behind : [255, 255, 255])].sort((one, other) => other - one)
    return (high + 0.05) / (low + 0.05)
  }
  return 0
}, text)

const expectSeen = async (page: Page, ...texts: readonly string[]) => {
  for (const text of texts) { await expect.poll(() => contrastOf(page, text), { message: `"${text}" can be seen`, timeout: 6000 }).toBeGreaterThan(4.5) }
}
/** What must be read must be readable on a wide screen and on a phone. */
const expectSeenOnBoth = async (page: Page, ...texts: readonly string[]) => {
  for (const width of [390, 1240]) {
    await page.setViewportSize({ height: 800, width })
    await expectSeen(page, ...texts)
  }
}
/** The signed-in frame, sent with `hidden: true`: nothing is drawn, and nothing is an error. */
const HIDDEN_SHELL = () => json(widget('Layout', 'app-shell', { hasSider: true, hidden: true, sider: { resourceRefId: 'sider' } }, [reference('sider', 'flexes', 'sider-content')]))
const groundOf = (page: Page) => page.evaluate(() => {
  const own = getComputedStyle(document.body).backgroundColor
  return own === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.documentElement).backgroundColor : own
})
const GROUND: Record<Mode, string> = { dark: 'rgb(7, 5, 12)', light: 'rgb(247, 246, 251)' }

const shot = async (page: Page, name: string, language: Language, mode: Mode) => {
  if (!process.env.START_PAGE_SHOTS) { return }
  for (const width of [1240, 390]) {
    await page.setViewportSize({ height: 800, width })
    await page.screenshot({ path: `${process.env.START_PAGE_SHOTS}/${name}_${mode}_${language}_${width}.png` })
  }
  await page.setViewportSize({ height: 800, width: 1240 })
}

/** The program's own first file, held back or answered otherwise. The stylesheet the page names is not touched. */
const entryScript = async (page: Page, answer: (route: Route) => unknown) => {
  await page.route('**/assets/index-*.js', (route) => { void answer(route) })
}
const NO_BRAND = /krateo/i

for (const mode of ['light', 'dark'] as const) {
  for (const language of ['en', 'it'] as const) {
    test.describe(`${mode}, ${language}`, () => {
      test.use({ colorScheme: mode, locale: language === 'it' ? 'it-IT' : 'en-US', viewport: { height: 800, width: 1240 } })
      const words = WORDS[language]

      test('while the program is on its way the page says that it is loading, on the ground of the chosen look', async ({ baseURL, page }) => {
        await mock(page, baseURL!)
        await entryScript(page, () => undefined)
        await page.goto('/', { waitUntil: 'commit' })
        await expectSeen(page, words.loading)
        expect(await groundOf(page)).toBe(GROUND[mode])
        expect(await page.title()).not.toMatch(NO_BRAND)
        await shot(page, 'A-loading', language, mode)
      })

      test('a stylesheet that does not arrive does not hold back the first text', async ({ baseURL, page }) => {
        await mock(page, baseURL!)
        await page.route('**/assets/*.css', () => undefined)
        await entryScript(page, () => undefined)
        await page.goto('/', { waitUntil: 'commit' })
        await expectSeen(page, words.loading)
        // In the document is not yet on the screen: a stylesheet in the head holds back the first DRAWING.
        await expect.poll(() => page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length), { timeout: 6000 }).toBe(1)
      })

      test('a program that cannot be fetched ends in a page with one way on', async ({ baseURL, page }) => {
        const asked = await mock(page, baseURL!)
        await entryScript(page, (route) => route.fulfill({ body: 'unavailable', contentType: 'text/plain', status: 503 }))
        await page.goto('/')
        await expectSeen(page, ...words.noProgram)
        await expect(page.getByRole('button')).toHaveCount(1)
        expect(await page.title()).not.toMatch(NO_BRAND)
        await shot(page, 'B-no-program', language, mode)
        const before = asked.documents.length
        await page.getByRole('button', { name: words.retry }).click()
        await expect.poll(() => asked.documents.length).toBe(before + 1)
      })

      test('on the return of a sign-in the way on is a new sign-in, and the code is never sent again', async ({ baseURL, page }) => {
        const asked = await mock(page, baseURL!)
        await entryScript(page, (route) => route.fulfill({ body: 'unavailable', contentType: 'text/plain', status: 503 }))
        await page.goto(RETURN)
        await expectSeen(page, ...words.noProgramOnReturn)
        expect(page.url()).not.toContain(CODE)
        await shot(page, 'B-no-program-return', language, mode)
        await page.waitForTimeout(1500)
        expect(asked.documents, 'no reload by itself').toHaveLength(1)
        await page.getByRole('button', { name: words.retry }).click()
        await page.waitForURL('**/login')
        expect(asked.withCode, 'only the first request carries the code').toHaveLength(1)
        expect(asked.exchange).toBe(0)
      })

      test('settings that cannot be read: a page that says so; the button reads them again and the sign-in goes on with one exchange', async ({ baseURL, page }) => {
        let ready = false
        const asked = await mock(page, baseURL!, { config: (_count, origin) => (ready ? settings(origin) : json('unavailable', 503)) })
        await startedHere(page)
        await page.goto(RETURN)
        await expectSeen(page, ...words.noSettings)
        await expect(page.getByRole('button')).toHaveCount(1)
        expect(await page.title()).not.toMatch(NO_BRAND)
        await shot(page, 'C-no-settings', language, mode)
        expect(asked.exchange).toBe(0)
        ready = true
        await page.getByRole('button', { name: words.retry }).click()
        await page.waitForURL('**/dashboard')
        expect(asked.exchange).toBe(1)
        expect(asked.documents).toHaveLength(1)
      })

      test('an error while the page is drawn: a page of the portal, without program lines or the address', async ({ baseURL, page }) => {
        const asked = await mock(page, baseURL!, { strategies: (origin) => json([null, strategy(origin)]) })
        const said: string[] = []
        page.on('console', (message) => { said.push(message.text()) })
        await startedHere(page)
        await page.goto(RETURN)
        await expectSeen(page, ...words.crash)
        await expect(page.getByRole('button', { name: words.retry })).toBeVisible()
        await expect(page.getByRole('button', { name: CATALOG[language]['app.auth.not-found.go-to-first'] })).toBeVisible()
        await shot(page, 'D-crash', language, mode)
        await page.getByText(words.details, { exact: true }).click()
        const all = await page.locator('body').innerText()
        expect(all).not.toMatch(/\bat \w+.*\d+:\d+|assets\/|Unexpected Application Error/)
        expect(all).not.toContain(CODE)
        expect(all).not.toContain('?')
        expect(said.join('\n')).not.toContain(CODE)
        await shot(page, 'D-crash-details', language, mode)
        expect(asked.exchange).toBe(0)
      })

      test('a signed-in frame that says it is hidden: the page that says it cannot be shown, not an empty ground', async ({ baseURL, page }) => {
        await signedIn(page)
        await mock(page, baseURL!, { language, shell: HIDDEN_SHELL })
        await page.goto('/')
        await expectSeenOnBoth(page, ...words.crash)
        await expect(page.getByRole('button', { name: words.retry })).toBeVisible()
        expect(await groundOf(page)).toBe(GROUND[mode])
        await shot(page, 'D-hidden-frame', language, mode)
      })

      test('signed in, while the frame is on its way: the same words as before the program', async ({ baseURL, page }) => {
        await signedIn(page)
        await mock(page, baseURL!, { language, shell: () => 'never' })
        await page.goto('/')
        // The person's own language is known: what is looked at is the wait for the frame, not the one before it.
        await expect(page.getByTestId('locale-boot-loading')).toHaveCount(0)
        await expect(page.locator('html')).toHaveAttribute('lang', language)
        await expectSeenOnBoth(page, words.loading)
        await shot(page, 'A-frame-on-its-way', language, mode)
      })

      test('signed in, while the menu is on its way: the page says that the portal is loading', async ({ baseURL, page }) => {
        await signedIn(page)
        await mock(page, baseURL!, { language, widgets: { 'sidebar-nav': () => 'never' } })
        await page.goto('/')
        await expect(page.locator('.ant-layout-header')).toBeVisible()
        await expectSeenOnBoth(page, words.loading)
        await shot(page, 'A-menu-on-its-way', language, mode)
      })
    })
  }
}

test.describe('every start ends in something a person can read', () => {
  test.use({ colorScheme: 'dark', locale: 'en-US' })
  const words = WORDS.en

  // The control of this file's own instrument: what is there but cannot be seen must not count.
  test('a text in the colour of its ground, and an emptied page, do not count as seen', async ({ baseURL, page }) => {
    await mock(page, baseURL!)
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(await contrastOf(page, 'Sign in')).toBeGreaterThan(4.5)
    await page.addStyleTag({ content: '* { color: rgb(7, 5, 12) !important; background: rgb(7, 5, 12) !important }' })
    expect(await contrastOf(page, 'Sign in')).toBeLessThan(1.1)
    await page.evaluate(() => { document.getElementById('root')!.replaceChildren() })
    expect(await contrastOf(page, 'Sign in')).toBe(0)
  })

  for (const [name, answer] of Object.entries({
    'a program broken off half way': { body: 'const a = {', contentType: 'application/javascript', status: 200 },
    'a program that is a page': { body: '<!DOCTYPE html><html></html>', contentType: 'text/html', status: 200 },
  })) {
    test(`${name} ends in the page that says it did not load`, async ({ baseURL, page }) => {
      await mock(page, baseURL!)
      await entryScript(page, (route) => route.fulfill(answer))
      await page.goto('/')
      await expectSeen(page, ...words.noProgram)
    })
  }

  test('a file the program needs that is missing ends in the page that says it did not load', async ({ baseURL, page }) => {
    await mock(page, baseURL!)
    await page.route('**/assets/vendor-react-*.js', (route) => route.fulfill({ body: '404', status: 404 }))
    await page.goto('/')
    await expectSeen(page, ...words.noProgram)
  })

  test('a program that never arrives: after a while the page says so, and a late one still starts', async ({ baseURL, page }) => {
    await page.clock.install()
    await mock(page, baseURL!)
    let held: Route | undefined
    await entryScript(page, (route) => { held = route })
    await page.goto('/login', { waitUntil: 'commit' })
    await expectSeen(page, words.loading)
    await page.clock.runFor(61_000)
    await expectSeen(page, ...words.noProgram)
    await held!.continue()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByText(words.noProgram[0])).toHaveCount(0)
  })

  for (const [name, answer] of Object.entries<Answer>({
    broken: { body: '{"api": {"AUTHN', contentType: 'application/json', status: 200 },
    'an empty object': json({}),
    refused: 'refused',
    'the page itself': { body: '<!DOCTYPE html><html></html>', contentType: 'text/html', status: 200 },
  })) {
    for (const path of ['/', '/login', '/auth']) {
      test(`settings that are ${name}, on ${path}: the page that says so`, async ({ baseURL, page }) => {
        const asked = await mock(page, baseURL!, { config: () => answer })
        await page.goto(path === '/auth' ? RETURN : path)
        await expectSeen(page, ...words.noSettings)
        expect(asked.exchange).toBe(0)
        expect(asked.documents, 'no reload by itself').toHaveLength(1)
      })
    }
  }

  test('settings that never answer: text all the while, then the page that says so', async ({ baseURL, page }) => {
    await page.clock.install()
    await mock(page, baseURL!, { config: () => 'never' })
    await page.goto('/login')
    await expectSeen(page, words.loading)
    await page.clock.runFor(31_000)
    await expectSeen(page, ...words.noSettings)
  })

  test('from the first drawing to the sign-in page there is always something to read', async ({ baseURL, page }) => {
    await page.addInitScript(() => {
      const looks: string[] = []
      Object.assign(window, { looks })
      const look = () => {
        if (document.body) { looks.push(document.body.innerText.trim()) }
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    await mock(page, baseURL!)
    await page.route('**/config/config.json', async (route) => {
      await new Promise((resolve) => { setTimeout(resolve, 3000) })
      await route.fulfill(settings(baseURL!))
    })
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    const looks = await page.evaluate(() => (window as unknown as { looks: string[] }).looks)
    expect(looks.length).toBeGreaterThan(20)
    expect(looks.filter((text) => text === '')).toHaveLength(0)
  })

  for (const [name, answer] of Object.entries<Answer>({
    'no body': { body: '', contentType: 'application/json', status: 200 },
    nothing: json(null),
    'no content': json({ apiVersion: API, kind: 'Layout', metadata: { name: 'app-shell', namespace: 'krateo-system' }, status: {} }),
    'no status': json({ apiVersion: API, kind: 'Layout', metadata: { name: 'app-shell', namespace: 'krateo-system' } }),
  })) {
    test(`a signed-in frame answered with ${name}: the page that says it cannot be shown`, async ({ baseURL, page }) => {
      await signedIn(page)
      await mock(page, baseURL!, { shell: () => answer })
      await page.goto('/')
      // An answer that is no widget is asked for three times more, 4.9 seconds in all, as every widget's is.
      await expect(page.getByText(words.crash[0])).toBeVisible({ timeout: 12_000 })
      await expectSeen(page, ...words.crash)
      await expect(page.getByRole('button', { name: words.retry })).toBeVisible()
    })
  }

  for (const [name, answer] of Object.entries<Answer>({ 'is refused by a broken server': json({ message: 'boom' }, 500), 'never answers': 'never' })) {
    test(`a signed-in frame whose read ${name} ends in a message with a way on, not in an endless wait`, async ({ baseURL, page }) => {
      await page.clock.install()
      await signedIn(page)
      await mock(page, baseURL!, { shell: () => answer })
      await page.goto('/')
      const wayOn = page.locator('#root').getByRole('button').filter({ visible: true })
      await expect(async () => {
        await page.clock.runFor(31_000)
        expect(await wayOn.count()).toBeGreaterThan(0)
      }).toPass({ timeout: 20_000 })
      await expect(page.getByText(words.loading)).toHaveCount(0)
    })
  }

  for (const [name, shell, sentence] of [['a frame that is hidden', HIDDEN_SHELL, WORDS.it.crash[0]], ['a frame that is on its way', () => 'never', WORDS.it.loading]] as [string, () => Answer, string][]) {
    test(`${name}, and known to be so before the person's language is: the page follows the language`, async ({ baseURL, page }) => {
      await signedIn(page)
      await mock(page, baseURL!, { language: 'it', languageAfter: 1500, shell })
      await page.goto('/')
      await expectSeen(page, words.loading)
      await expectSeen(page, sentence)
    })
  }

  test('a person who asked for less movement: the text is there and nothing turns, before the program and after it', async ({ baseURL, page }) => {
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    await signedIn(page)
    await mock(page, baseURL!, { shell: () => 'never' })
    let held: Route | undefined
    await entryScript(page, (route) => { held = route })
    await page.goto('/', { waitUntil: 'commit' })
    const turning = () => page.evaluate(() => [...document.querySelectorAll('svg')].filter((svg) => getComputedStyle(svg).animationName !== 'none').length)
    await expectSeen(page, words.loading)
    expect(await turning()).toBe(0)
    await held!.continue()
    await expect(page.locator('html')).not.toHaveAttribute('data-start')
    await expectSeen(page, words.loading)
    expect(await turning()).toBe(0)
  })

  for (const [name, bad] of [['nothing', () => json(null)], ['a frame that is hidden', HIDDEN_SHELL]] as [string, () => Answer][]) {
    test(`an open portal whose frame is renewed with ${name}: "Try again" reads the frame again, and a text not yet sent to Agentiko is still there`, async ({ baseURL, page }) => {
      let shell = () => json(WIDGETS['app-shell']) as Answer
      let reads = 0
      await page.clock.install()
      await signedIn(page)
      const asked = await mock(page, baseURL!, {
        config: (_count, origin) => {
          const usual = JSON.parse(settings(origin).body) as { api: Record<string, string> }
          return json({ ...usual, api: { ...usual.api, AGENTIKO_API_BASE_URL: `${origin}/agent` } })
        },
        shell: () => {
          reads += 1
          return shell()
        },
      })
      await page.route('**/agent/**', (route) => route.fulfill(json({})))
      await page.goto('/dashboard')
      await page.locator('button[aria-pressed]').filter({ hasText: 'Agentiko' })
        .first()
        .click()
      const draft = page.getByRole('textbox').last()
      await draft.fill('a question not sent yet')
      await page.evaluate(() => { Object.assign(window, { sameDocument: true }) })

      // The connection was away and is back: what is older than half a minute is read again.
      shell = bad
      await page.clock.fastForward(40_000)
      await page.evaluate(() => window.dispatchEvent(new Event('offline')))
      await page.waitForTimeout(200)
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await expect(page.getByText(words.crash[0])).toBeVisible({ timeout: 12_000 })

      shell = () => json(WIDGETS['app-shell'])
      const before = reads
      await page.getByRole('button', { name: words.retry }).click()
      await expect(page.getByText('The dashboard page body')).toBeVisible()
      await expect(page.getByText(words.crash[0])).toHaveCount(0)
      expect(reads).toBe(before + 1)
      expect(await page.evaluate(() => 'sameDocument' in window), 'the page was not loaded anew').toBe(true)
      expect(asked.documents).toHaveLength(1)
      await expect(page.getByRole('textbox').last()).toHaveValue('a question not sent yet')
    })

    test(`a frame answered with ${name}, and again after "Try again": the person sees that it is read, then the same page`, async ({ baseURL, page }) => {
      await signedIn(page)
      const asked = await mock(page, baseURL!, { shell: bad })
      await page.goto('/')
      await expect(page.getByText(words.crash[0])).toBeVisible({ timeout: 12_000 })
      // The second read takes a second, so that what stands on the screen meanwhile can be looked at.
      await page.route(/\/sp\/.*name=app-shell/, async (route) => {
        await new Promise((resolve) => { setTimeout(resolve, 1000) })
        await route.fallback()
      })
      await page.getByRole('button', { name: words.retry }).click()
      await expect(page.getByText(words.loading).or(page.locator('.ant-btn-loading'))).toBeVisible()
      await expect(page.locator('.ant-btn-loading')).toHaveCount(0, { timeout: 15_000 })
      await expect(page.getByText(words.crash[0])).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('button', { name: words.retry })).toBeEnabled()
      expect(asked.documents).toHaveLength(1)
    })
  }

  // The control of the hidden frame: a part of a page that says it is not needed stays away, as it always did.
  test('a part inside a page that says it is hidden stays away, and the rest of the page is there', async ({ baseURL, page }) => {
    await signedIn(page)
    await mock(page, baseURL!, { widgets: {
      hello: () => json(widget('Paragraph', 'hello', { hidden: true, text: 'The dashboard page body' })),
      'page-dashboard': () => json(widget('Flex', 'page-dashboard', { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'hello' }, { resourceRefId: 'other' }] }, [reference('hello', 'paragraphs', 'hello'), reference('other', 'paragraphs', 'other')])),
      other: () => json(widget('Paragraph', 'other', { text: 'The other part' })),
    } })
    await page.goto('/dashboard')
    await expect(page.getByText('The other part')).toBeVisible()
    await expect(page.getByText('The dashboard page body')).toHaveCount(0)
    await expect(page.getByText(words.crash[0])).toHaveCount(0)
  })

  // The control of the return of a sign-in below: on any other page a file that went with an older version still loads the page again, once.
  test('a file that is missing on an ordinary page loads the page again once, and never in a loop', async ({ baseURL, page }) => {
    await signedIn(page)
    // The program carries the text widget; a chart comes in a file of its own.
    const asked = await mock(page, baseURL!, { widgets: {
      chart: () => json(widget('BarChart', 'chart', { data: [] })),
      'page-dashboard': () => json(widget('Flex', 'page-dashboard', { allowedResources: ['paragraphs', 'barcharts'], items: [{ resourceRefId: 'hello' }, { resourceRefId: 'chart' }] }, [reference('hello', 'paragraphs', 'hello'), reference('chart', 'barcharts', 'chart')])),
    } })
    await page.route('**/assets/BarChart-*.js', (route) => route.fulfill({ body: '404', status: 404 }))
    await page.goto('/dashboard')
    await expect.poll(() => asked.documents.length).toBe(2)
    await page.waitForTimeout(4000)
    expect(asked.documents).toHaveLength(2)
    await expect(page.getByText('The dashboard page body')).toBeVisible()
  })

  test('an error outside the pages does not leave an empty ground', async ({ baseURL, page }) => {
    await page.addInitScript(() => {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its element below
      const ask = Element.prototype.querySelectorAll
      Element.prototype.querySelectorAll = function querySelectorAll(this: Element, selector: string) {
        if (String(selector).includes('apple-touch-icon')) { throw new Error('made up, outside the pages') }
        return ask.call(this, selector)
      }
    })
    await mock(page, baseURL!)
    await page.goto('/login')
    await expectSeen(page, ...words.crash)
  })

  for (const [name, answer] of Object.entries({
    'no body': { body: '', contentType: 'application/json', status: 200 },
    null: json(null),
    'a page': { body: '<!DOCTYPE html><html></html>', contentType: 'text/html', status: 200 },
    'no token': json({ ...PERSON, accessToken: undefined }),
  })) {
    test(`a sign-in answered with ${name} ends in a message with a way on, after one exchange`, async ({ baseURL, page }) => {
      const asked = await mock(page, baseURL!, { exchange: () => answer })
      await startedHere(page)
      await page.goto(RETURN)
      await expect(page.getByText('Authentication in progress')).toHaveCount(0, { timeout: 6000 })
      await expect(page.locator('main, #root').getByRole('link').or(page.getByRole('button'))
        .first()).toBeVisible()
      expect(asked.exchange).toBe(1)
      expect(new URL(page.url()).pathname).toBe('/auth')
    })
  }

  test('a session that cannot be stored ends in a message, not in a wait', async ({ baseURL, page }) => {
    const asked = await mock(page, baseURL!)
    await startedHere(page)
    await page.addInitScript(() => {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called on its storage below
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function setItem(this: Storage, key: string, value: string) {
        if (key === 'K_user') { throw new DOMException('full', 'QuotaExceededError') }
        set.call(this, key, value)
      }
    })
    await page.goto(RETURN)
    await expect(page.getByText('Authentication in progress')).toHaveCount(0, { timeout: 6000 })
    await expect(page.locator('#root').getByRole('link').or(page.getByRole('button'))
      .first()).toBeVisible()
    expect(asked.exchange).toBe(1)
  })

  test('a sign-in method without a path ends in a message with a way on, and nothing is exchanged', async ({ baseURL, page }) => {
    const asked = await mock(page, baseURL!, { strategies: (origin) => json([{ ...strategy(origin), path: undefined }]) })
    await startedHere(page)
    await page.goto(RETURN)
    await expect(page.getByText('Authentication in progress')).toHaveCount(0, { timeout: 6000 })
    await expect(page.locator('#root').getByRole('link').or(page.getByRole('button'))
      .first()).toBeVisible()
    expect(asked.exchange).toBe(0)
  })

  test('a browser that denies its storage: a page of the portal, not program lines', async ({ baseURL, page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('denied', 'SecurityError') } })
    })
    await mock(page, baseURL!)
    await page.goto(RETURN)
    await expect.poll(async () => (await page.locator('body').innerText()).trim().length, { timeout: 6000 }).toBeGreaterThan(20)
    await page.waitForTimeout(1500)
    const all = await page.locator('body').innerText()
    expect(all).not.toMatch(/Unexpected Application Error|assets\/|\bat \w+.*\d+:\d+/)
    await expect(page.getByRole('button').or(page.getByRole('link')).first()).toBeVisible()
  })

  test('a person whose groups hold an empty entry: never program lines', async ({ baseURL, page }) => {
    const asked = await mock(page, baseURL!, { exchange: () => json({ ...PERSON, groups: ['devs', null] }) })
    await startedHere(page)
    await page.goto(RETURN)
    await expect.poll(() => asked.exchange).toBe(1)
    await page.waitForTimeout(2500)
    expect(await page.locator('body').innerText()).not.toMatch(/Unexpected Application Error|assets\//)
  })

  // The control of everything above: a sign-in with nothing wrong is what it was.
  test('a good sign-in: one page load, one read of the settings, one exchange, and the page the person wanted', async ({ baseURL, page }) => {
    const asked = await mock(page, baseURL!)
    await startedHere(page)
    await page.goto(RETURN)
    await page.waitForURL('**/dashboard')
    await expect(page.getByText('The dashboard page body')).toBeVisible()
    await page.waitForTimeout(1000)
    expect(asked.documents).toHaveLength(1)
    expect(asked.withCode).toHaveLength(1)
    expect(asked.config).toBe(1)
    expect(asked.exchange).toBe(1)
    expect(await page.title()).toBe('Dashboard')
  })

  test('a program that arrives after the page said it did not load: the sign-in still goes on, with one exchange', async ({ baseURL, page }) => {
    await page.clock.install()
    const asked = await mock(page, baseURL!)
    await startedHere(page)
    let held: Route | undefined
    await entryScript(page, (route) => { held = route })
    await page.goto(RETURN, { waitUntil: 'commit' })
    await expectSeen(page, words.loading)
    await page.clock.runFor(61_000)
    await expectSeen(page, ...words.noProgramOnReturn)
    expect(page.url()).not.toContain(CODE)
    await held!.continue()
    await page.waitForURL('**/dashboard')
    expect(asked.exchange).toBe(1)
    expect(asked.withCode).toHaveLength(1)
  })

  test('a stylesheet that never arrives ends in the page that says it did not load; one that is late starts the portal with its look', async ({ baseURL, page }) => {
    await page.clock.install()
    await mock(page, baseURL!)
    const held: Route[] = []
    await page.route('**/assets/index-*.css', (route) => { held.push(route) })
    await page.goto('/login', { waitUntil: 'commit' })
    await expectSeen(page, words.loading)
    await page.clock.runFor(61_000)
    await expectSeen(page, ...words.noProgram)
    for (const route of held) { await route.continue() }
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden')
  })

  // An installation may set a policy of its own at its gateway. This one, a common one, lets no script run that stands in the page itself.
  const underStrictPolicy = (page: Page) => page.route((url) => /^\/(?:login|auth)?$/.test(url.pathname), async (route) => {
    const response = await route.fetch()
    await route.fulfill({ headers: { ...response.headers(), 'content-security-policy': "script-src 'self'" }, response })
  })
  /** The look the stylesheets give, and what is left of the start page's own. */
  const lookOf = (page: Page) => page.evaluate(() => ({
    bodyFont: getComputedStyle(document.body).fontFamily,
    ground: getComputedStyle(document.documentElement).backgroundColor,
    media: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((link) => link.media),
    overflow: getComputedStyle(document.documentElement).overflow,
    startLook: document.documentElement.hasAttribute('data-start'),
    title: getComputedStyle(document.querySelector('h1, h2, h3')!).fontFamily,
    titleSize: getComputedStyle(document.querySelector('h1, h2, h3')!).fontSize,
  }))

  for (const strict of [false, true]) {
    test(`${strict ? 'under a policy that allows no script in the page' : 'without such a policy (control)'}: the portal has its look, nothing of the start page is left, and a sign-in goes on`, async ({ baseURL, page }) => {
      const asked = await mock(page, baseURL!)
      const refused: string[] = []
      page.on('console', (message) => {
        if (/Content Security Policy/i.test(message.text())) { refused.push(message.text()) }
      })
      const heading = page.getByRole('heading', { name: 'Sign in' })
      await page.goto('/login')
      await expect(heading).toBeVisible()
      const usual = await lookOf(page)
      expect(usual).toMatchObject({ overflow: 'hidden', startLook: false })
      expect(usual.media.length).toBeGreaterThan(0)
      expect(usual.media.every((media) => media === 'all')).toBe(true)
      if (strict) {
        await underStrictPolicy(page)
        await page.goto('/login')
        await expect(heading).toBeVisible()
        expect(refused.length, 'the policy is in force').toBeGreaterThan(0)
        expect(await lookOf(page)).toEqual(usual)
      }
      await page.evaluate(() => {
        localStorage.setItem('KrateoSL', 'st-1')
        localStorage.setItem('KrateoSLV', 'verifier')
      })
      await page.goto(RETURN)
      await page.waitForURL('**/dashboard')
      expect(asked.exchange).toBe(1)
      await expect(page.locator('html')).not.toHaveAttribute('data-start')
    })
  }

  test('under a policy that allows no script in the page, a program that does not arrive leaves the text that says it is loading', async ({ baseURL, page }) => {
    await page.clock.install()
    await mock(page, baseURL!)
    await underStrictPolicy(page)
    await entryScript(page, (route) => route.fulfill({ body: 'unavailable', contentType: 'text/plain', status: 503 }))
    await page.goto('/login')
    await page.clock.runFor(61_000)
    await expectSeen(page, words.loading)
    await expect(page.getByText(words.noProgram[0])).toHaveCount(0)
  })

  test('a stylesheet that cannot be had does not keep the portal from starting', async ({ baseURL, page }) => {
    await mock(page, baseURL!)
    await page.route('**/assets/index-*.css', (route) => route.fulfill({ body: '404', status: 404 }))
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  })

  test('a file that is missing at the return of a sign-in never loads the page again by itself', async ({ baseURL, page }) => {
    const asked = await mock(page, baseURL!)
    await startedHere(page)
    await page.route('**/assets/tracing-*.js', (route) => route.fulfill({ body: '404', status: 404 }))
    await page.goto(RETURN)
    await page.waitForURL('**/dashboard')
    expect(asked.documents).toHaveLength(1)
    expect(asked.exchange).toBe(1)
  })

  test('the look and the language chosen earlier in this browser win over the system, before the program is there', async ({ baseURL, page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('krateo-theme-mode', 'light')
      localStorage.setItem('krateo-visitor-locale', 'it')
    })
    await mock(page, baseURL!)
    await entryScript(page, () => undefined)
    await page.goto('/', { waitUntil: 'commit' })
    await expectSeen(page, WORDS.it.loading)
    expect(await groundOf(page)).toBe(GROUND.light)
  })

  test('the symbol in the tab is nobody\'s until the settings are read, then the portal\'s', async ({ baseURL, page }) => {
    let ready = false
    await mock(page, baseURL!, { config: (_count, origin) => (ready ? settings(origin) : json({}, 503)) })
    const icons = () => page.evaluate(() => [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')].map((link) => link.getAttribute('href') ?? ''))
    await page.goto('/login')
    await expectSeen(page, ...words.noSettings)
    expect((await icons()).length).toBeGreaterThan(0)
    expect((await icons()).every((href) => href.startsWith('data:'))).toBe(true)
    ready = true
    await page.getByRole('button', { name: words.retry }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await expect.poll(async () => (await icons()).every((href) => href.startsWith('/'))).toBe(true)
    expect(await page.title()).toBe('Krateo')
  })
})
