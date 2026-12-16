/**
 * A BUTTON INSIDE AN ALERT DOES WHAT THE BUTTON SAYS (`Alert.actions`).
 *
 * The Alert names two Buttons in its resourcesRefs; they are drawn in the alert's box, a click on one sends that
 * Button's write (and only that one), and an entry the caller may not use is simply not there.
 *
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const get = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })

test('the buttons sit inside the alert, a click sends only its own write, a denied one is absent', async ({ page }) => {
  const snowplow = 'http://localhost:4174/sp'
  const writes: string[] = []
  const button = (name: string, label: string, target: string) => widget('Button', name, {
    actions: { rest: [{ id: name, resourceRefId: 'post', type: 'rest' }] },
    clickActionId: name,
    label,
  }, [{ allowed: true, id: 'post', path: `/call?apiVersion=v1&resource=configmaps&name=${target}&namespace=krateo-system`, payload: { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: target, namespace: 'krateo-system' } }, verb: 'POST' }])
  const fixtures: Record<string, unknown> = {
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [get('main', 'alerts', 'diagnosis')]),
    diagnosis: widget('Alert', 'diagnosis', { actions: [{ resourceRefId: 'recheck' }, { resourceRefId: 'denied' }], showIcon: true, title: 'The cluster cannot be reached', type: 'error' }, [get('recheck', 'buttons', 'recheck')]),
    recheck: button('recheck', 'Check again', 'recheck-1'),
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
    if (request.method() === 'POST' && url.pathname.endsWith('/call')) {
      if (url.searchParams.get('resource') === 'configmaps') { writes.push(url.searchParams.get('name') ?? '') }
      return route.fulfill({ body: JSON.stringify({ apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: 'x', uid: 'u' } }), contentType: 'application/json', status: 201 })
    }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')

  const alert = page.getByRole('alert')
  const check = alert.getByRole('button', { name: 'Check again' })
  await expect(check).toBeVisible()
  // One button: the entry that is not in the refs draws nothing.
  await expect(alert.getByRole('button')).toHaveCount(1)

  await check.click()
  // A write asks first: confirm it.
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ timeout: 3000 })
  await dialog.getByRole('button', { name: /confirm|ok|apply|create|send/i }).last().click()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toBe('recheck-1')
})
