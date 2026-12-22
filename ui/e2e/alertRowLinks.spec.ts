/**
 * THE OPEN LIST OF AN ALERT HAS LINKS (`Alert.rowItems[].href`).
 *
 * The Alert lists what stands in the way as lines drawn straight away (no disclosure); a line with an `href` is a link, the others stay text.
 * One picture of it is attached to the run (`alert-row-links`).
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

test('the lines of the open list are links where they have an href, the others stay text', async ({ page }, testInfo) => {
  const snowplow = 'http://localhost:4174/sp'
  const fixtures: Record<string, unknown> = {
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [get('main', 'alerts', 'blocked')]),
    blocked: widget('Alert', 'blocked', {
      description: 'Something still uses it. Remove or change what is listed, then delete it again.',
      rowItems: [
        { href: '/resources/orders/rbac.authorization.k8s.io/v1/rolebindings/orders-readers', text: 'RoleBinding orders-readers' },
        { href: '/groups/g-ops', text: 'Group /projects/orders-team/ops' },
        { text: 'Everyone who signs in through Corporate with department = orders' },
      ],
      showIcon: true,
      title: 'This group can’t be deleted yet',
      type: 'warning',
    }),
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
    const url = new URL(route.request().url())
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')

  const alert = page.getByRole('alert')
  await expect(alert).toBeVisible()
  // Open at once: no disclosure button, the list is there.
  await expect(alert.getByRole('button')).toHaveCount(0)
  await expect(alert.getByRole('link')).toHaveCount(2)
  await expect(alert.getByRole('link', { name: 'Group /projects/orders-team/ops' })).toHaveAttribute('href', '/groups/g-ops')
  await expect(alert.getByText('Everyone who signs in through Corporate with department = orders')).toBeVisible()
  expect(await alert.getByText('Everyone who signs in through Corporate with department = orders').evaluate((el) => el.closest('a'))).toBeNull()
  const picture = testInfo.outputPath('alert-row-links.png')
  await alert.screenshot({ path: picture })
  await testInfo.attach('alert-row-links', { contentType: 'image/png', path: picture })
})
