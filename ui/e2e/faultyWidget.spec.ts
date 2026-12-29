/**
 * One faulty part never takes the page down: the rest of the container is still drawn.
 *
 * `E2E_DARK=1` draws it in dark, `E2E_SHOTS=<dir>` saves pictures.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'
const SHOTS = process.env.E2E_SHOTS ?? ''

test.use({ colorScheme: process.env.E2E_DARK === '1' ? 'dark' : 'light' })

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown = []) => ({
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
const button = { actions: { navigate: [{ id: 'go', path: '/simple-guide', resourceRefId: 'go', type: 'navigate' }] }, clickActionId: 'go', label: 'Old button' }
// What snowplow answers for a ref to a kind that is not installed: not allowed, the reason, and NO path.
const notInstalled = { allowed: false, error: { code: 424, message: 'The type pages is not installed on this cluster.', reason: 'FailedDependency' }, id: 'go', verb: 'GET' }
const page = (name: string, first: string) => widget('Flex', name, { allowedResources: ['buttons', 'paragraphs'], items: [{ resourceRefId: 'first' }, { resourceRefId: 'second' }], vertical: true }, [ref('first', 'buttons', first), ref('second', 'paragraphs', 'second')])

const fixtures: Record<string, unknown> = {
  'broken-answer': widget('Button', 'broken-answer', button, {}),
  'old-ref': widget('Button', 'old-ref', button, [notInstalled]),
  'page-broken': page('page-broken', 'broken-answer'),
  'page-old': page('page-old', 'old-ref'),
  second: widget('Paragraph', 'second', { text: 'I am the second widget' }),
}

const open = async (browserPage: Page, slug: string) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await browserPage.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await browserPage.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await browserPage.goto(`/public/${slug}`)
}

test('a button whose ref names a kind that is not installed is drawn, and so is the text beside it', async ({ page: browserPage }) => {
  await open(browserPage, 'old')
  await expect(browserPage.getByText('I am the second widget')).toBeVisible()
  await expect(browserPage.getByRole('button', { name: 'Old button' })).toBeVisible()
  await expect(browserPage.getByText('Error while rendering widget')).toHaveCount(0)
  if (SHOTS) { await browserPage.screenshot({ path: `${SHOTS}/faulty-old-ref-${process.env.E2E_DARK === '1' ? 'dark' : 'light'}.png` }) }
})

test('a part whose answer cannot be read shows the error in its own place only', async ({ page: browserPage }) => {
  await open(browserPage, 'broken')
  await expect(browserPage.getByText('I am the second widget')).toBeVisible()
  await expect(browserPage.getByText('Error while rendering widget')).toHaveCount(1)
  if (SHOTS) { await browserPage.screenshot({ path: `${SHOTS}/faulty-broken-answer-${process.env.E2E_DARK === '1' ? 'dark' : 'light'}.png` }) }
})
