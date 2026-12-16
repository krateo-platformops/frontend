/**
 * A FORM WHOSE SUBMIT READS: IT ASKS FOR THE OBJECT ITS REF NAMES, THEN OPENS THE NEXT PAGE.
 *
 * Some forms write nothing: the person types an address and a version, presses the button, and the next page
 * opens with both in its URL. The submit is a GET on a ref that carries a name and a namespace, and the form's
 * own values name no object, so the ref's target has to reach the server as it was declared.
 *
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
/* eslint-disable no-template-curly-in-string -- the action's address is a jq expression, a literal ${...}. */
import { expect, test } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const READ = '/call?apiVersion=templates.krateo.io%2Fv1&resource=restactions&name=catalog-state&namespace=krateo-system'
const NEXT = '/catalog/add?name=shop&version=1.3.0'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

test('the read goes to the ref\'s own name and namespace, and the next page opens', async ({ page }) => {
  const snowplow = 'http://localhost:4174/sp'
  const reads: URL[] = []
  const fixtures: Record<string, unknown> = {
    add: widget('Form', 'add', {
      actions: { rest: [{ headers: [], id: 'resolve', onSuccessNavigateTo: '${ "/catalog/add?name=shop&version=" + .json.version }', resourceRefId: 'state-read', type: 'rest' }] },
      buttonConfig: { primary: { label: 'Register' }, secondary: { hidden: true } },
      initialValues: { url: 'oci://registry.example/charts/shop', version: '1.3.0' },
      stringSchema: JSON.stringify({ properties: { url: { title: 'Chart URL', type: 'string' }, version: { title: 'Chart version', type: 'string' } }, required: ['url', 'version'], type: 'object' }),
      submitActionId: 'resolve',
    }, [{ allowed: true, id: 'state-read', path: READ, payload: {}, verb: 'GET' }]),
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [
      { allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=add&namespace=krateo-system`, payload: {}, verb: 'GET' },
    ]),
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
    if (url.pathname.endsWith('/jq')) { return route.fulfill({ body: JSON.stringify(NEXT), contentType: 'application/json', status: 200 }) }
    if (request.method() === 'GET' && url.searchParams.get('resource') === 'restactions') {
      reads.push(url)
      // What the server answers a read that lost its namespace.
      return url.searchParams.get('namespace') === 'krateo-system' && url.searchParams.get('name') === 'catalog-state'
        ? route.fulfill({ body: JSON.stringify({ kind: 'RESTAction', metadata: { name: 'catalog-state', namespace: 'krateo-system' }, status: {} }), contentType: 'application/json', status: 200 })
        : route.fulfill({ body: JSON.stringify({ code: 400, kind: 'Status', message: "missing 'namespace' query parameter", reason: 'BadRequest', status: 'Failure' }), contentType: 'application/json', status: 400 })
    }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })

  await page.goto('/')
  await page.getByRole('button', { name: 'Register' }).click()

  await expect.poll(() => reads.length).toBe(1)
  expect(reads[0].searchParams.get('name')).toBe('catalog-state')
  expect(reads[0].searchParams.get('namespace')).toBe('krateo-system')
  await expect(page).toHaveURL(/\/catalog\/add\?name=shop&version=1\.3\.0$/)
  // Nothing was written: no refusal, and no notice that something was updated.
  await expect(page.getByText(/BadRequest/)).toHaveCount(0)
  await expect(page.getByText(/updated/i)).toHaveCount(0)
})
