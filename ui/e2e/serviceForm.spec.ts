/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
/**
 * A FORM THAT SUBMITS THROUGH A SERVICE ACTION ("Create group").
 *
 * The submit is a `service` action with no `path`: it goes to the service's prefix itself, with what was typed as the body
 * and the person's token in Authorization. A refusal is shown in the form, above its buttons, with the action's sentence
 * and what stands in the way (linked where the action says), and what was typed is kept. A service the installation does
 * not list draws the submit disabled, with its reason. Signed in; every backend is mocked with `page.route`.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const SHOTS = process.env.SHOTS_DIR

const form = {
  apiVersion: api,
  kind: 'Form',
  metadata: { name: 'group-form', namespace: 'krateo-system', uid: 'uid-group-form' },
  spec: {
    widgetData: {
      actions: {
        service: [{
          causeLinks: [{ path: '/groups/${field}', reason: 'Group' }],
          errorMessage: 'A group with that name already exists.',
          id: 'create',
          method: 'POST',
          payloadToOverride: [{ name: 'name', value: '${.json.name}' }],
          service: 'groups',
          type: 'service',
        }],
      },
      allowedResources: [],
      buttonConfig: { primary: { label: 'Create group' }, secondary: { hidden: true } },
      layout: 'vertical',
      stringSchema: JSON.stringify({ properties: { name: { title: 'Group name', type: 'string' } }, required: ['name'], type: 'object' }),
      submitActionId: 'create',
      title: 'New group',
    },
  },
  status: { resourcesRefs: { items: [] } },
}
const shell = {
  apiVersion: api,
  kind: 'Layout',
  metadata: { name: 'app-shell', namespace: 'krateo-system', uid: 'uid-shell' },
  spec: { widgetData: { content: 'main', hasSider: false } },
  status: { resourcesRefs: { items: [{ allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=group-form&namespace=krateo-system`, payload: {}, verb: 'GET' }] }, widgetData: { content: 'main', hasSider: false } },
}
const fixtures: Record<string, unknown> = { 'app-shell': shell, 'group-form': { ...form, status: { resourcesRefs: { items: [] }, widgetData: form.spec.widgetData } } }

const open = async (page: Page, services: string | undefined) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.setViewportSize({ height: 700, width: 1000 })
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: {
        AUTHN_API_BASE_URL: `${snowplow}/authn`,
        EVENTS_API_BASE_URL: `${snowplow}/events`,
        EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`,
        INIT,
        ...(services ? { SERVICE_ACTIONS: services } : {}),
        SNOWPLOW_API_BASE_URL: snowplow,
      },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    // The payload override `${.json.name}` is evaluated by snowplow's /jq: here, it answers what was typed.
    if (new URL(route.request().url()).pathname.endsWith('/jq')) { return route.fulfill({ body: JSON.stringify('orders-team'), contentType: 'application/json', status: 200 }) }
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
}

test('Create group posts to the prefix itself; a refusal is shown in the form with its causes and what was typed is kept', async ({ page }) => {
  const sent: { auth: string | undefined; body: unknown; method: string; url: string }[] = []
  await open(page, JSON.stringify({ groups: { prefix: '/identity/v1/groups' } }))
  await page.route('**/identity/v1/groups', (route) => {
    const request = route.request()
    sent.push({ auth: request.headers().authorization, body: request.postDataJSON() as unknown, method: request.method(), url: new URL(request.url()).pathname })
    if (sent.length === 1) {
      return route.fulfill({
        body: JSON.stringify({ details: { causes: [{ field: 'orders-team', message: 'already exists', reason: 'Group' }] }, message: 'exists: SECRET-SERVICE-TEXT' }),
        contentType: 'application/json',
        status: 409,
      })
    }
    return route.fulfill({ body: JSON.stringify({ id: 'g1' }), contentType: 'application/json', status: 201 })
  })
  await page.goto('/')

  await page.getByLabel('Group name').fill('orders-team')
  await page.getByRole('button', { name: 'Create group' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button').last().click()
  await expect(dialog).toHaveCount(0)
  const alert = page.locator('[data-form-failure]')
  await expect(alert).toBeVisible()
  await expect(alert).toContainText('A group with that name already exists.')
  await expect(alert).toContainText('What stands in the way:')
  await expect(alert.getByRole('link', { name: 'orders-team' })).toHaveAttribute('href', '/groups/orders-team')
  await expect(alert).toContainText('already exists')
  await expect(alert).not.toContainText('SECRET-SERVICE-TEXT')
  await expect(page.getByLabel('Group name')).toHaveValue('orders-team')
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/service-form-refused.png` }) }

  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ auth: 'Bearer SYNTHETIC-TOKEN-never-leaves', body: { name: 'orders-team' }, method: 'POST', url: '/identity/v1/groups' })
})

test('a service the installation does not list draws the submit disabled, with its reason', async ({ page }) => {
  const sent: string[] = []
  await open(page, undefined)
  await page.route('**/identity/**', (route) => {
    sent.push(route.request().url())

    return route.fulfill({ status: 201 })
  })
  await page.goto('/')

  await page.getByLabel('Group name').fill('orders-team')
  const submit = page.getByRole('button', { name: 'Create group' })
  await expect(submit).toBeDisabled()
  await page.getByText('Create group').first().hover({ force: true })
  await page.locator('span[tabindex="0"]').filter({ has: submit }).focus()
  await expect(page.getByRole('tooltip')).toContainText('Changes to this aren’t set up on this installation.')
  if (SHOTS) { await page.screenshot({ path: `${SHOTS}/service-form-disabled.png` }) }
  expect(sent).toEqual([])
})
