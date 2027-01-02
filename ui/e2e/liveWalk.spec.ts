/**
 * THE LIVE SUITE'S CHECKS, EACH PROVED ON A PORTAL BROKEN TO TRIP IT (../e2e-live/walk.ts).
 *
 * The suite runs against installed portals, where a check that cannot fail would read as a healthy page. Here
 * it walks the real built app over a stubbed portal of two pages: the sound one passes with no finding, and
 * each broken one is reported for its own fault, on its own page only.
 */
import { type BrowserContext, expect, test } from '@playwright/test'

import { brokenValues, comparePages, guardWrites, isWrite, rawKeys, walkPortal } from '../e2e-live/walk'

const api = 'widgets.templates.krateo.io/v1beta1'
const call = (resource: string, name: string) => `/call?apiVersion=${encodeURIComponent(api)}&resource=${resource}&name=${name}&namespace=krateo-system`
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: call(resource, name), payload: {}, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const pageOf = (name: string, body: string) => widget('Flex', name, { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'body' }] }, [ref('body', 'paragraphs', body)])

type Answer = { body?: unknown; hold?: true; status?: number }
type Broken = {
  /** Replaces the answer of one widget. */
  answers?: Record<string, Answer>
  /** Runs in the page before the app. */
  script?: () => void
}

const portal = (): Record<string, unknown> => ({
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'body-one': widget('Paragraph', 'body-one', { text: 'The first page' }),
  'body-two': widget('Paragraph', 'body-two', { text: 'The second page, labelled app.kubernetes.io/name' }),
  'page-one': pageOf('page-one', 'body-one'),
  'page-two': pageOf('page-two', 'body-two'),
  'sidebar-nav': widget('Menu', 'sidebar-nav', {
    items: [
      { label: 'One', order: 1, path: '/one', resourceRefId: 'one' },
      { label: 'Two', order: 2, path: '/two', resourceRefId: 'two' },
    ],
  }, [ref('one', 'flexes', 'page-one'), ref('two', 'flexes', 'page-two')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
})

/** What snowplow says with each answer it stores: the key its changes are announced under, and what the answer holds. */
const followed = (name: string) => ({ 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': `v1.${name}`, 'X-Snowplow-Refresh-Key': `key-${name}`, 'X-Snowplow-Refreshes-Accepts': 'key' })

const serve = async (context: BrowserContext, { answers = {}, script }: Broken) => {
  await context.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  if (script) { await context.addInitScript(script) }
  await context.route('**/config/config.json', (route) => {
    const base = `${new URL(route.request().url()).origin}/sp`
    return route.fulfill({
      body: JSON.stringify({
        api: { AUTHN_API_BASE_URL: `${base}/authn`, EVENTS_API_BASE_URL: `${base}/events`, EVENTS_PUSH_API_BASE_URL: `${base}/events`, INIT: call('layouts', 'app-shell'), SNOWPLOW_API_BASE_URL: base },
        params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
      }),
      contentType: 'application/json',
    })
  })
  const widgets = portal()
  await context.route('**/sp/**', async (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    if (pathname.endsWith('/refreshes')) {
      await route.fulfill({ body: ': connected\n\n', contentType: 'text/event-stream', headers: { 'X-Snowplow-Refreshes-Accepts': 'key' } })
      return
    }
    const name = searchParams.get('name') ?? ''
    const answer: Answer = answers[name] ?? { body: widgets[name] }
    if (answer.hold) { return }
    const body = answer.body ?? { message: 'not here' }
    await route.fulfill({ body: JSON.stringify(body), contentType: 'application/json', headers: answer.body && !answer.status ? followed(name) : {}, status: answer.status ?? (answer.body ? 200 : 404) })
  })
}

const walk = async (context: BrowserContext, broken: Broken = {}) => {
  await serve(context, broken)
  const refused = await guardWrites(context)
  const report = await walkPortal(context, { settleTimeout: 8000 })
  const findings = (path: string) => report.results.filter((result) => result.path === path).flatMap((result) => result.findings)
  return { findings, refused, report }
}

test('a sound portal passes: both pages found, at both sizes, with no finding and no write', async ({ context }) => {
  const { refused, report } = await walk(context)
  expect(report.pages).toEqual(['/one', '/two'])
  expect(report.results.map(({ path, viewport }) => `${path} ${viewport}`)).toEqual(['/one desktop', '/one phone', '/two desktop', '/two phone'])
  expect(report.results.flatMap(({ findings }) => findings)).toEqual([])
  expect(refused).toEqual([])
})

const text = (value: string): Answer => ({ body: widget('Paragraph', 'body-two', { text: value }) })
const FAULTS: { broken: Broken; name: string; says: RegExp }[] = [
  { broken: { answers: { 'body-two': { body: { message: 'boom' }, status: 500 } } }, name: 'a part whose read answers 500', says: /^500 from \/sp\/call$/ },
  { broken: { answers: { 'body-two': { body: { message: 'gone' }, status: 404 } } }, name: 'a part that is not there', says: /not found/ },
  { broken: { answers: { 'body-two': { hold: true } } }, name: 'a page that never finishes', says: /^still loading after 8 s, waiting for body-two$/ },
  { broken: { answers: { 'body-two': text('app.alerts.no-such-key') } }, name: 'a message key shown as text', says: /^message key shown as text: app\.alerts\.no-such-key$/ },
  { broken: { answers: { 'body-two': text('Owner: [object Object]') } }, name: 'an object printed as text', says: /^shows "\[object Object\]"$/ },
  { broken: { answers: { 'page-two': { body: widget('Flex', 'page-two', { allowedResources: ['paragraphs'], items: [] }) } } }, name: 'an empty page', says: /^the page is empty$/ },
  {
    broken: { script: () => {
      new MutationObserver(() => {
        const main = document.querySelector('main')
        if (window.location.pathname !== '/two' || !main || document.getElementById('wide')) { return }
        const wide = document.createElement('div')
        wide.id = 'wide'
        wide.style.cssText = 'width:3000px;height:1px'
        main.append(wide)
      }).observe(document, { childList: true, subtree: true })
    } },
    name: 'a page wider than the screen',
    says: /^scrolls sideways by \d+ px$/,
  },
  {
    broken: { script: () => {
      if (window.location.pathname !== '/two') { return }
      setTimeout(() => { throw new Error('broken on purpose') }, 200)
    } },
    name: 'a script error',
    says: /^script error: broken on purpose$/,
  },
  {
    broken: { script: () => {
      if (window.location.pathname !== '/two') { return }
      const send = window.fetch.bind(window)
      window.fetch = (input, init) => {
        const url = input instanceof Request ? input.url : String(input)
        return new URL(url, window.location.href).pathname.endsWith('/refreshes') ? new Promise<Response>(() => undefined) : send(input, init)
      }
    } },
    name: 'a stream of live changes that never opens',
    says: /^the stream of live changes did not open$/,
  },
]

for (const { broken, name, says } of FAULTS) {
  test(`${name} is reported, on its own page only`, async ({ context }) => {
    test.setTimeout(90_000)
    const { findings } = await walk(context, broken)
    expect(findings('/two').some((finding) => says.test(finding)), `findings: ${JSON.stringify(findings('/two'))}`).toBe(true)
    expect(findings('/one')).toEqual([])
  })
}

test('a read left behind by the page before does not keep the next one loading', async ({ context }) => {
  test.setTimeout(90_000)
  // The page the walk starts from keeps reading while the next document is on its way: those reads belong to it, and nobody ends them.
  await context.route('**/one', async (route) => {
    if (route.request().isNavigationRequest()) {
      await new Promise((resolve) => { setTimeout(resolve, 1500) })
    }
    await route.fallback()
  })
  const { report } = await walk(context, { answers: { 'left-behind': { hold: true } },
    script: () => {
      if (window.location.pathname !== '/') { return }
      setInterval(() => { void fetch('/sp/call?name=left-behind').catch(() => undefined) }, 200)
    } })
  expect(report.results.flatMap(({ findings }) => findings)).toEqual([])
})

test('a write the portal attempts is refused before it leaves, and named', async ({ context }) => {
  const { refused } = await walk(context, { script: () => {
    if (window.location.pathname !== '/two') { return }
    void fetch('/sp/call?name=body-two', { method: 'POST' }).catch(() => undefined)
  } })
  expect([...new Set(refused)]).toEqual(['POST /sp/call'])
})

test('reads that travel as a POST are not writes; every other POST is', () => {
  for (const path of ['/call/read', '/jq', '/export', '/refreshes', '/telemetry/v1/traces']) { expect(isWrite('POST', `https://portal.test${path}`), path).toBe(false) }
  for (const path of ['/call', '/call/read/x', '/a2a/agent']) { expect(isWrite('POST', `https://portal.test${path}`), path).toBe(true) }
  for (const method of ['PUT', 'PATCH', 'DELETE']) { expect(isWrite(method, 'https://portal.test/call/read'), method).toBe(true) }
})

test('only a catalog key counts as one, and only a whole broken value', () => {
  expect(rawKeys('app.kubernetes.io/name, app.example.com and app.alerts.anything')).toEqual(['app.alerts.anything'])
  expect(brokenValues('NaNoWriMo, Banana')).toEqual([])
  expect(brokenValues('Cost: NaN €')).toEqual(['NaN'])
})

test('a page another installation of the release has is reported missing', () => {
  expect(comparePages(['/one', '/three'], ['/one', '/two'])).toEqual({ extra: ['/three'], missing: ['/two'] })
})
