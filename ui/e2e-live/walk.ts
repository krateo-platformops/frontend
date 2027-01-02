import type { BrowserContext, Page, Request, Response } from '@playwright/test'

import en from '../src/i18n/en.json' with { type: 'json' }

/**
 * The checks of the live suite, apart from how it is started: open every page an INSTALLED portal lists in
 * its own navigation and say what is wrong with each. It knows no provider, cluster, hostname or page name:
 * the pages are the routes the portal's Menu registered for the person signed in.
 *
 * It takes the signed-in browser context from its caller, so the same code runs against a real installation
 * (portal.live.ts) and against stubbed portals that are broken on purpose (../e2e/liveWalk.spec.ts).
 */

export type Viewport = { height: number; name: string; width: number }
export const VIEWPORTS: Viewport[] = [{ height: 900, name: 'desktop', width: 1440 }, { height: 844, name: 'phone', width: 390 }]

export interface PageResult {
  /** What is wrong; empty means the page passed. */
  findings: string[]
  /** The language the page was drawn in (`<html lang>`), which a personal language setting can decide. */
  lang: string
  /** Seen, and not a fault by itself: a part the person may not read. */
  notes: string[]
  path: string
  viewport: string
}

export interface WalkReport {
  /** Routes with a parameter (`/compositions/{name}`): there is no address to open without an object to name. */
  parameterised: string[]
  pages: string[]
  results: PageResult[]
}

/* ---------------------------------------------------------------- the read-only guard */

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
/** The POSTs that carry a question in their body: widget reads, jq evaluation, table export, the live-refresh subscription, browser traces. */
const READ_POSTS = [/\/call\/read$/, /\/jq$/, /\/export$/, /\/refreshes$/, /\/v1\/traces$/]

export const isWrite = (method: string, url: string): boolean => {
  if (READ_METHODS.has(method)) { return false }
  return !(method === 'POST' && READ_POSTS.some((read) => read.test(new URL(url).pathname)))
}

/** Refuses every write the portal attempts, before it leaves the browser, and records it. Install it after signing in. */
export const guardWrites = async (context: BrowserContext): Promise<string[]> => {
  const refused: string[] = []
  await context.route((url) => url.protocol.startsWith('http'), async (route) => {
    const request = route.request()
    if (!isWrite(request.method(), request.url())) {
      await route.fallback()
      return
    }
    refused.push(`${request.method()} ${new URL(request.url()).pathname}`)
    await route.abort('blockedbyclient')
  })
  return refused
}

/* ---------------------------------------------------------------- what a page may not show */

const KEYS = new Set(Object.keys(en))
const KEY_FAMILIES = new Set([...KEYS].map((key) => key.split('.').slice(0, 2).join('.')))

/**
 * Message keys shown to the reader instead of their text. A key this checkout has never heard of still counts
 * when its family (`app.alerts`) is known: that is what a page newer than the frontend shows. Names such as
 * `app.kubernetes.io` have no family here.
 */
export const rawKeys = (text: string): string[] => {
  const found = text.match(/\bapp\.[a-z0-9-]+(?:\.[a-z0-9-]+)+/g) ?? []
  return [...new Set(found.filter((key) => KEYS.has(key) || KEY_FAMILIES.has(key.split('.').slice(0, 2).join('.'))))]
}

const BROKEN_VALUES = ['[object Object]', 'Invalid Date', 'NaN']
export const brokenValues = (text: string): string[] => BROKEN_VALUES.filter((value) => (
  new RegExp(`(^|[^\\w])${value.replace(/[[\]]/g, '\\$&')}($|[^\\w])`).test(text)
))

/** The states in which a page or a part says it could not be shown, by the hook each draws. */
const FAILED_STATES: Record<string, string> = {
  '[data-failed-part]': 'a part could not be shown',
  '[data-testid="forbidden-page"]': 'the page is listed in the navigation but refused',
  '[data-testid="widget-dependency-missing"]': 'something the page needs is not installed',
  '[data-testid="widget-error"]': 'a part failed',
  '[data-testid="widget-notfound"]': 'something the page reads was not found',
  '[data-testid="widget-timeout"]': 'a part timed out',
}
const DENIED = '[data-testid="widget-forbidden"]'
const LOADING = '.ant-skeleton'

const excerpt = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 160)

const visibleTexts = async (page: Page, selector: string): Promise<string[]> => {
  const hits = await page.locator(selector).filter({ visible: true }).all()
  return Promise.all(hits.map(async (hit) => excerpt(await hit.innerText())))
}

/* ---------------------------------------------------------------- one page */

/** Reads still in flight. A stream (`/refreshes`, notifications) never finishes, so it is not one. */
const trackReads = (page: Page) => {
  const open = new Set<Request>()
  let quietSince = Date.now()
  let seen = false
  const isRead = (request: Request) => /\/(call|call\/read|jq)$/.test(new URL(request.url()).pathname)
  const start = (request: Request) => {
    if (!isRead(request)) { return }
    seen = true
    open.add(request)
  }
  const end = (request: Request) => {
    if (open.delete(request)) { quietSince = Date.now() }
  }
  page.on('request', start)
  page.on('requestfinished', end)
  page.on('requestfailed', end)
  return {
    /** False until the page has read something: before that, silence only means the app has not started. */
    quietFor: (ms: number) => seen && open.size === 0 && Date.now() - quietSince >= ms,
    stop: () => {
      page.off('request', start)
      page.off('requestfinished', end)
      page.off('requestfailed', end)
    },
    /** What is still being read, by the object it names. */
    waitingFor: () => [...new Set([...open].map((request) => {
      const { pathname, searchParams } = new URL(request.url())
      return searchParams.get('name') ?? pathname
    }))],
  }
}

/** How long the page may take to open its stream once everything on it has been read. */
const STREAM_WAIT = 5000

/**
 * Whether the page opened the stream that tells it of changes (`/refreshes`). A page that never does looks sound and goes stale
 * without a word. It has reason to open one as soon as an answer named the key its changes are announced under.
 */
const trackStream = (page: Page) => {
  const seen = { named: false, opened: false }
  const onResponse = (response: Response) => {
    if (!response.ok()) { return }
    if (new URL(response.url()).pathname.endsWith('/refreshes')) { seen.opened = true }
    if (response.headers()['x-snowplow-refresh-key']) { seen.named = true }
  }
  page.on('response', onResponse)
  return {
    isMissing: async (): Promise<boolean> => {
      if (!seen.named) { return false }
      const until = Date.now() + STREAM_WAIT
      while (!seen.opened && Date.now() < until) {
        // eslint-disable-next-line no-await-in-loop -- a poll: each look waits for the one before
        await page.waitForTimeout(100)
      }
      // An installation can turn live updates off.
      return !seen.opened && page.evaluate(async () => {
        const config = await (await fetch('/config/config.json')).json() as { api?: { WIDGET_LIVE_REFRESH_ENABLED?: boolean } }
        return config.api?.WIDGET_LIVE_REFRESH_ENABLED !== false
      })
    },
    stop: () => { page.off('response', onResponse) },
  }
}

type Outcome = 'empty' | 'loading' | 'ready'

/**
 * Waits until nothing is being read, no placeholder is drawn and the page shows something. When time runs out,
 * says which of the two it was: a page that is quiet and shows nothing is empty, not slow.
 */
const settle = async (page: Page, reads: ReturnType<typeof trackReads>, timeout: number): Promise<Outcome> => {
  const until = Date.now() + timeout
  let outcome: Outcome = 'loading'
  while (Date.now() < until) {
    // eslint-disable-next-line no-await-in-loop -- a poll: each look waits for the one before
    const placeholders = await page.locator(LOADING).filter({ visible: true }).count()
    if (reads.quietFor(1000) && placeholders === 0) {
      // eslint-disable-next-line no-await-in-loop -- as above
      const text = await page.evaluate(() => document.querySelector('main')?.innerText.trim() ?? '')
      if (text !== '') { return 'ready' }
      outcome = 'empty'
    } else {
      outcome = 'loading'
    }
    // eslint-disable-next-line no-await-in-loop -- as above
    await page.waitForTimeout(250)
  }
  return outcome
}

const inspect = async (page: Page, path: string, viewport: Viewport, settleTimeout: number): Promise<PageResult> => {
  const findings: string[] = []
  const notes: string[] = []
  const onPageError = (error: Error) => { findings.push(`script error: ${excerpt(error.message)}`) }
  const onResponse = (response: { status: () => number; url: () => string }) => {
    if (response.status() === 401 || response.status() >= 500) { findings.push(`${response.status()} from ${new URL(response.url()).pathname}`) }
  }
  // Leave the page before first: a read it still has open is dropped with it and may never be reported as ended, so it must not be counted here.
  await page.goto('about:blank')
  const reads = trackReads(page)
  const stream = trackStream(page)
  page.on('pageerror', onPageError)
  page.on('response', onResponse)
  try {
    await page.setViewportSize({ height: viewport.height, width: viewport.width })
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    const outcome = await settle(page, reads, settleTimeout)
    if (outcome === 'loading') {
      const waiting = reads.waitingFor()
      findings.push(`still loading after ${settleTimeout / 1000} s${waiting.length > 0 ? `, waiting for ${waiting.join(', ')}` : ''}`)
    }
    if (outcome === 'empty') { findings.push('the page is empty') }
    if (await stream.isMissing()) { findings.push('the stream of live changes did not open') }

    const landed = new URL(page.url()).pathname
    if (landed !== path) { findings.push(`opened ${landed} instead`) }

    for (const [selector, meaning] of Object.entries(FAILED_STATES)) {
      // eslint-disable-next-line no-await-in-loop -- one page, read in order
      for (const text of await visibleTexts(page, selector)) { findings.push(`${meaning}: ${text}`) }
    }
    for (const text of await visibleTexts(page, DENIED)) { notes.push(`not allowed to read: ${text}`) }

    const body = await page.locator('body').innerText()
    for (const key of rawKeys(body)) { findings.push(`message key shown as text: ${key}`) }
    for (const value of brokenValues(body)) { findings.push(`shows "${value}"`) }

    const over = await page.evaluate(() => Math.max(...[document.documentElement, ...document.querySelectorAll('main')].map((el) => el.scrollWidth - el.clientWidth)))
    if (over > 1) { findings.push(`scrolls sideways by ${over} px`) }

    const lang = await page.evaluate(() => document.documentElement.lang)
    return { findings: [...new Set(findings)], lang, notes: [...new Set(notes)], path, viewport: viewport.name }
  } finally {
    reads.stop()
    stream.stop()
    page.off('pageerror', onPageError)
    page.off('response', onResponse)
  }
}

/* ---------------------------------------------------------------- the walk */

/** The routes the portal's Menu registered for this person, as the app keeps them. */
const readRoutes = async (page: Page, timeout: number): Promise<string[]> => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem('routes') ?? '[]') as unknown[]).length > 0, null, { timeout })
  const paths = await page.evaluate(() => (JSON.parse(localStorage.getItem('routes') ?? '[]') as { path: string }[]).map((route) => route.path))
  return [...new Set(paths)].sort()
}

export const walkPortal = async (context: BrowserContext, options: {
  /** Called for a page with findings while it is still on screen. */
  onFailure?: (page: Page, result: PageResult) => Promise<void>
  settleTimeout?: number
  viewports?: Viewport[]
} = {}): Promise<WalkReport> => {
  const { onFailure, settleTimeout = 45_000, viewports = VIEWPORTS } = options
  const page = await context.newPage()
  const routes = await readRoutes(page, settleTimeout)
  const parameterised = routes.filter((path) => /[{:]/.test(path))
  const pages = routes.filter((path) => !parameterised.includes(path))
  const results: PageResult[] = []
  for (const path of pages) {
    for (const viewport of viewports) {
      // eslint-disable-next-line no-await-in-loop -- one page at a time, as a person opens them
      const result = await inspect(page, path, viewport, settleTimeout)
      results.push(result)
      // eslint-disable-next-line no-await-in-loop -- the shot is of the page just inspected
      if (result.findings.length > 0) { await onFailure?.(page, result) }
    }
  }
  await page.close()
  return { pages, parameterised, results }
}

/**
 * Compares the pages found with those another installation of the same release listed. The navigation shows only
 * what is installed, so a page whose chart never arrived is invisible to the walk itself.
 */
export const comparePages = (found: string[], expected: string[]): { extra: string[]; missing: string[] } => ({
  extra: found.filter((path) => !expected.includes(path)),
  missing: expected.filter((path) => !found.includes(path)),
})
