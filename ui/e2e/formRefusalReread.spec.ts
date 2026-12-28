/**
 * A FORM'S REFUSAL SURVIVES THE REREAD THE REFUSAL ITSELF CAUSES.
 *
 * A Form's write is refused (409). The action also sets a page extra (`onErrorSetExtras`) so that the page's widgets are read
 * again. Every widget of the page carries the page's action extras in its read, so the Form is read again too, shows its
 * loading state, and mounts anew: the sentence that explains the refusal must still be on the page, after the reread and for as
 * long as the person has not changed the form, sent it again or left the page.
 *
 * The sentence is sampled in the page every 100 ms for 3 s, so a sentence that appears for a moment and goes is seen as gone.
 * The control is the same form WITHOUT the extra: no reread, the sentence stays.
 *
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const SENTENCE = 'The person could not be added.'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })

const open = async (page: Page, withExtra: boolean) => {
  const snowplow = 'http://localhost:4174/sp'
  const reads: string[] = []
  const writes: string[] = []
  const fixtures: Record<string, unknown> = {
    add: widget('Form', 'add', {
      actions: {
        rest: [{
          errorMessage: SENTENCE,
          id: 'add',
          ...(withExtra ? { onErrorSetExtras: { probeRefused: 'yes' } } : {}),
          resourceRefId: 'post-person',
          type: 'rest',
        }],
      },
      buttonConfig: { primary: { label: 'Add person' }, secondary: { hidden: true } },
      initialValues: { username: 'cy' },
      stringSchema: JSON.stringify({ properties: { username: { title: 'Username', type: 'string' } }, required: ['username'], type: 'object' }),
      submitActionId: 'add',
    }, [{ allowed: true, id: 'post-person', path: '/call?apiVersion=v1&resource=configmaps&name=-&namespace=krateo-system', payload: { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: 'p', namespace: 'krateo-system' } }, verb: 'POST' }]),
    'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
    'page-people': widget('Flex', 'page-people', { items: [{ resourceRefId: 'add' }], vertical: true }, [ref('add', 'forms', 'add')]),
    'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'People', order: 1, path: '/people', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-people')]),
    'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  }
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const name = url.searchParams.get('name') ?? ''
    if (url.pathname.endsWith('/call') && request.method() === 'POST' && url.searchParams.get('resource') === 'configmaps') {
      writes.push(`${url.pathname}${url.search}`)
      return route.fulfill({ body: JSON.stringify({ apiVersion: 'v1', code: 409, kind: 'Status', message: 'refused with 409', reason: 'Conflict', status: 'Failure' }), contentType: 'application/json', status: 409 })
    }
    if (name === 'add') { reads.push(`${request.method()} ${url.pathname}${url.search.includes('extras') ? ' (extras on the query)' : ''}`) }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/people')
  return { reads, writes }
}

/** Whether the sentence was on the page at each 100 ms for 3 s: one true or false per sample, taken inside the page. */
const sample = (page: Page) => page.evaluate((sentence) => new Promise<boolean[]>((resolve) => {
  const seen: boolean[] = []
  const timer = setInterval(() => {
    seen.push(document.body.innerText.includes(sentence))
    if (seen.length === 30) {
      clearInterval(timer)
      resolve(seen)
    }
  }, 100)
}), SENTENCE)

/** The samples from the first one that shows the sentence on: it must not go again. */
const afterFirst = (samples: boolean[]) => (samples.includes(true) ? samples.slice(samples.indexOf(true)) : [false])

const refuse = async (page: Page, seen: Awaited<ReturnType<typeof open>>) => {
  await page.getByRole('button', { name: 'Add person' }).waitFor()
  await page.getByRole('button', { name: 'Add person' }).click()
  // Every write asks first (a mutating verb is always gated), and the dialog opens a moment AFTER the click, once the
  // request body is built: wait for it, never ask once whether it is there yet.
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: /confirm|ok|apply|create|send|add/i }).last().click()
  await expect.poll(() => seen.writes.length).toBe(1)
}

test('the page is read again after the refusal, and the sentence is on the page afterwards and stays', async ({ page }) => {
  const seen = await open(page, true)
  await page.getByRole('button', { name: 'Add person' }).waitFor()
  const before = seen.reads.length
  await refuse(page, seen)
  const samples = await sample(page)
  expect(seen.reads.length - before, `the form was read again: ${seen.reads.slice(before).join(' | ')}`).toBeGreaterThan(0)
  expect(samples.at(-1), `the sentence at the end of 3 s; samples ${samples.map(Number).join('')}`).toBe(true)
  expect(afterFirst(samples).every(Boolean), `the sentence goes once it has shown; samples ${samples.map(Number).join('')}`).toBe(true)
})

test('control, no extra: no reread, the sentence stays', async ({ page }) => {
  const seen = await open(page, false)
  await page.getByRole('button', { name: 'Add person' }).waitFor()
  const before = seen.reads.length
  await refuse(page, seen)
  const samples = await sample(page)
  expect(seen.reads.length - before, 'no reread without the extra').toBe(0)
  expect(afterFirst(samples).every(Boolean), `samples ${samples.map(Number).join('')}`).toBe(true)
})
