/**
 * OPENING A PAGE ASKS FOR EACH PART ONCE, and once more at most after the live stream lists it.
 *
 * The parts here are like those that read a database: snowplow stores no answer of theirs, so none carries a key or a digest, and each
 * answers at its own moment. Each new answer opens the live stream again. The portal below does what snowplow does for such a part: an
 * opening that names it by anything but the key snowplow derives for it brings one event, and an event is a read.
 */
import { createServer, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

import { type BrowserContext, expect, type Page, test } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const call = (resource: string, name: string) => `/call?apiVersion=${encodeURIComponent(api)}&resource=${resource}&name=${name}&namespace=krateo-system`
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: call(resource, name), payload: {}, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const names = (prefix: string, count: number) => Array.from({ length: count }, (_unused, index) => `${prefix}-${index}`)
const ONE = names('one', 20)
const TWO = names('two', 5)
const pageOf = (name: string, parts: string[]) => widget('Flex', name, { allowedResources: ['paragraphs'], items: parts.map((part) => ({ resourceRefId: part })), vertical: true }, parts.map((part) => ref(part, 'paragraphs', part)))
const WIDGETS: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'page-one': pageOf('page-one', ONE),
  'page-two': pageOf('page-two', TWO),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'One', order: 1, path: '/one', resourceRefId: 'one' }, { label: 'Two', order: 2, path: '/two', resourceRefId: 'two' }] }, [ref('one', 'flexes', 'page-one'), ref('two', 'flexes', 'page-two')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}
const isSlow = (name: string) => /^(one|two)-\d+$/.test(name)

/** A real server: a stubbed route cannot hold a stream open. */
class Portal {
  readonly reads: { name: string; older: boolean; seconds: number }[] = []
  readonly open = new Set<ServerResponse>()
  openings = 0
  /** When the outside service was last asked for each part. */
  private readonly asked = new Map<string, number>()
  private server!: Server
  constructor(private readonly capabilities: string[]) {}

  async start(): Promise<string> {
    this.server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://portal')
      const allowed = ['authorization', 'content-type', 'traceparent', 'tracestate', 'baggage', ...(this.capabilities.includes('call.olderResponse') ? ['cache-control'] : [])]
      const cors = { 'Access-Control-Allow-Headers': allowed.join(', '), 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': '*, Age, X-Snowplow-Refresh-Key, X-Snowplow-Refresh-Class, X-Snowplow-Refresh-Digest, X-Snowplow-Refreshes-Accepts' }
      if (request.method === 'OPTIONS') {
        response.writeHead(204, cors).end()
        return
      }
      const json = (body: unknown, headers: Record<string, string> = {}) => { response.writeHead(200, { ...cors, 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(body)) }
      if (url.pathname === '/capabilities') {
        json({ capabilities: this.capabilities })
        return
      }
      if (url.pathname === '/refreshes') {
        let body = ''
        request.on('data', (chunk: Buffer) => { body += chunk.toString() })
        request.on('end', () => {
          this.openings += 1
          response.writeHead(200, { ...cors, 'Content-Type': 'text/event-stream', 'X-Snowplow-Refreshes-Accepts': 'key' })
          response.write(': connected\n\n')
          this.open.add(response)
          const keepalive = setInterval(() => { response.write(': keepalive\n\n') }, 20_000)
          response.on('close', () => {
            clearInterval(keepalive)
            this.open.delete(response)
          })
          for (const { held, key, name } of JSON.parse(body) as { held?: string; key?: string; name: string }[]) {
            if (isSlow(name) && held === undefined && key !== `derived-${name}`) { response.write(`event: refresh\ndata: ${key} derived-${name}\n\n`) }
          }
        })
        return
      }
      const name = url.searchParams.get('name') ?? ''
      if (isSlow(name)) {
        // What it answered is used again only when it was asked less than that many seconds ago.
        const seconds = Number(/max-stale=(\d+)/.exec(request.headers['cache-control'] ?? '')?.[1] ?? 0)
        const older = Date.now() - (this.asked.get(name) ?? 0) < seconds * 1000
        this.reads.push({ name, older, seconds })
        if (!older) { this.asked.set(name, Date.now()) }
        const answer = () => { json(widget('Paragraph', name, { text: `Figures of ${name}` }), older ? { Age: '1' } : {}) }
        setTimeout(answer, older ? 0 : 300 + 260 * Number(name.split('-')[1]))
        return
      }
      json(WIDGETS[name] ?? {}, { 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': `v1.${name}`, 'X-Snowplow-Refresh-Key': `key-${name}`, 'X-Snowplow-Refreshes-Accepts': 'key' })
    })
    await new Promise<void>((resolve) => { this.server.listen(0, '127.0.0.1', resolve) })
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
  }

  stop(): void {
    this.server.closeAllConnections()
    this.server.close()
  }

  /** Whether any read of these parts since then said that what the outside service had answered before will do. */
  anyMaxStale(parts: string[], since: number): boolean {
    return this.reads.slice(since).some(({ name, seconds }) => seconds > 0 && parts.includes(name))
  }

  /** Reads of each part. */
  counts(parts: string[]) {
    const of = parts.map((part) => this.reads.filter(({ name }) => name === part).length)
    return { fewest: Math.min(...of), most: Math.max(...of) }
  }
}

const open = async (context: BrowserContext, base: string): Promise<Page> => {
  await context.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await context.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${base}/authn`, EVENTS_API_BASE_URL: `${base}/events`, EVENTS_PUSH_API_BASE_URL: `${base}/events`, INIT: call('layouts', 'app-shell'), SNOWPLOW_API_BASE_URL: base },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  const page = await context.newPage()
  await page.goto('/one')
  await expect(page.getByText('Figures of one-19')).toBeVisible({ timeout: 30_000 })
  // Whatever the last answer set off has run by then: the longest answer takes 5.3 s.
  await page.waitForTimeout(8000)
  return page
}

const VERSIONS = [
  { capabilities: ['refreshes.key'], name: 'snowplow 1.12.102', takesOlder: false },
  { capabilities: ['call.olderResponse', 'refreshes.key'], name: 'a snowplow that takes max-stale', takesOlder: true },
]

for (const { capabilities, name, takesOlder } of VERSIONS) {
  test.describe(name, () => {
    let portal: Portal
    let page: Page
    test.beforeEach(async ({ context }) => {
      test.setTimeout(240_000)
      portal = new Portal(capabilities)
      page = await open(context, await portal.start())
    })
    test.afterEach(() => { portal.stop() })

    test('20 parts that answer one after the other: each is read once, and once more after it is listed', () => {
      const counts = portal.counts(ONE)
      process.stdout.write(`${name}: ${portal.openings} openings, reads of a part: ${counts.fewest} to ${counts.most}, with max-stale: ${portal.reads.filter(({ seconds }) => seconds > 0).length}\n`)
      expect(counts.most).toBeLessThanOrEqual(2)
      // Said only where it is understood. The longest answers took 5 s, so nobody may ask for anything older than a few seconds more.
      const said = portal.reads.map(({ seconds }) => seconds)
      expect(Math.max(...said) > 0).toBe(takesOlder)
      expect(Math.max(...said)).toBeLessThan(15)
      expect(portal.open.size).toBe(1)
    })

    test('another page, with other parts: those of the first one are not read', async () => {
      const before = portal.counts(ONE).most
      await page.getByText('Two', { exact: true }).click()
      await expect(page.getByText('Figures of two-4')).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(4000)
      expect(portal.counts(ONE).most).toBe(before)
      expect(portal.counts(TWO).most).toBeLessThanOrEqual(2)
    })

    test('back on the first page, at once and after a while: each part is read once more each time', async () => {
      const visit = async (link: string, last: string) => {
        await page.getByText(link, { exact: true }).click()
        await expect(page.getByText(`Figures of ${last}`)).toBeVisible({ timeout: 30_000 })
        await page.waitForTimeout(9000)
      }
      const first = portal.counts(ONE)
      // Within 30 s the page shows the answer it has, and the live stream has it read.
      await visit('Two', 'two-4')
      const left = portal.reads.length
      await visit('One', 'one-19')
      const second = portal.counts(ONE)
      // What the page shows is from before it was left: that will not do.
      expect(portal.anyMaxStale(ONE, left)).toBe(false)
      expect([second.fewest, second.most]).toEqual([first.fewest + 1, first.most + 1])
      // Later the page reads it by itself, and that is the only read.
      await visit('Two', 'two-4')
      await page.waitForTimeout(31_000)
      await visit('One', 'one-19')
      const third = portal.counts(ONE)
      expect([third.fewest, third.most]).toEqual([second.fewest + 1, second.most + 1])
    })

    test('the stream breaks off: each part is read once more, and no more than that', async () => {
      const before = portal.counts(ONE)
      const { openings } = portal
      const broken = portal.reads.length
      portal.open.forEach((stream) => { stream.end() })
      await expect.poll(() => portal.openings, { timeout: 20_000 }).toBeGreaterThan(openings)
      await page.waitForTimeout(12_000)
      const after = portal.counts(ONE)
      expect(portal.anyMaxStale(ONE, broken)).toBe(false)
      expect(after.fewest).toBe(before.fewest + 1)
      expect(after.most).toBe(before.most + 1)
    })
  })
}
