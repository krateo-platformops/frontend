/**
 * A FORM WHOSE SUBMIT READS, AND OPENS THE NEXT PAGE WITH WHAT WAS TYPED: THE REDIRECT EXPRESSION'S INPUT.
 *
 * The definition is the blueprint onboarding page's first step as its chart ships it: two typed fields, a
 * GET on a ref (no body at all), and an `onSuccessNavigateTo` that builds the address from `.json.url` and
 * `.json.version`. The `/jq` stand-in really evaluates the expression on the input the page sends, so a page that
 * sends an input without the typed values fails here as it did on a cluster (`split cannot be applied to: null`).
 *
 * Signed in; every other backend is mocked with `page.route`; nothing leaves the machine.
 */
/* eslint-disable no-template-curly-in-string -- the action's address is a jq expression, a literal ${...}. */
import { expect, test, type Page } from '@playwright/test'

import { answerJq } from './realJq'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const READ = '/call?apiVersion=templates.krateo.io%2Fv1&resource=restactions&name=blueprint-onboard-state&namespace=krateo-system'

/** The chart's expression, verbatim. */
const ONBOARD_ADDRESS = '${ "/blueprints/onboard?name=" + (.json.url | split("/") | last | split(":")[0]) + "&url=" + (.json.url | @uri) + "&version=" + (.json.version | @uri) }'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const open = async (page: Page, address: string) => {
  const snowplow = 'http://localhost:4174/sp'
  const fixtures: Record<string, unknown> = {
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [
      { allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=resolve&namespace=krateo-system`, payload: {}, verb: 'GET' },
    ]),
    resolve: widget('Form', 'resolve', {
      actions: { rest: [{ headers: [], id: 'resolve', onSuccessNavigateTo: address, resourceRefId: 'onboard-state-read', type: 'rest' }] },
      buttonConfig: { primary: { label: 'Register' } },
      initialValues: { url: '', version: '' },
      layout: 'vertical',
      stringSchema: '{"type":"object","required":["url","version"],"properties":{"url":{"type":"string","title":"Chart URL"},"version":{"type":"string","title":"Chart version"}}}',
      submitActionId: 'resolve',
    }, [{ allowed: true, id: 'onboard-state-read', path: READ, payload: {}, verb: 'GET' }]),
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
    if (url.pathname.endsWith('/jq')) { return answerJq(route) }
    if (request.method() === 'GET' && url.searchParams.get('resource') === 'restactions') {
      return route.fulfill({ body: JSON.stringify({ kind: 'RESTAction', metadata: { name: 'blueprint-onboard-state', namespace: 'krateo-system' }, status: {} }), contentType: 'application/json', status: 200 })
    }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await page.getByLabel('Chart URL').fill('oci://registry.example/charts/app-with-repo')
  await page.getByLabel('Chart version').fill('0.1.3')
}

test('Register opens the page with the chart in the address, the expression read on what was typed', async ({ page }) => {
  await open(page, ONBOARD_ADDRESS)
  await page.getByRole('button', { name: 'Register' }).click()
  await expect(page).toHaveURL(/\/blueprints\/onboard\?name=app-with-repo&url=oci%3A%2F%2Fregistry\.example%2Fcharts%2Fapp-with-repo&version=0\.1\.3$/)
})

test('an expression that cannot be evaluated does not navigate, and the person is told', async ({ page }) => {
  await open(page, '${ "/blueprints/onboard?name=" + (.json.nothing | split("/") | last) }')
  await page.getByRole('button', { name: 'Register' }).click()
  // A read saved nothing, so the notice does not say "Saved".
  await expect(page.getByText('The next page couldn’t be opened')).toBeVisible()
  await expect(page.getByText(/Saved/)).toHaveCount(0)
  await expect(page).not.toHaveURL(/blueprints\/onboard/)
})
