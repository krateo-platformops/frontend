/**
 * A REFUSAL SAYS WHAT THE REFUSAL WAS (`errorMessageCases`).
 *
 * One Button writes; the platform refuses it twice, first as 409 and then as 404. The action's cases word each
 * refusal by its status, so the person reads a different plain sentence each time, the platform's own words stay behind
 * Details, and a status no case names keeps the standard sentence.
 *
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const open = async (page: Page, statuses: number[]) => {
  const snowplow = 'http://localhost:4174/sp'
  const writes: string[] = []
  const fixtures: Record<string, unknown> = {
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=buttons&apiVersion=${api}&name=register&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
    register: widget('Button', 'register', {
      actions: {
        rest: [{
          errorMessageCases: [
            { fallback: 'A blueprint with that name is already registered.', key: 'e2e.cases.conflict', status: '409' },
            { fallback: 'That blueprint no longer exists.', key: 'e2e.cases.gone', status: '404' },
          ],
          id: 'register',
          resourceRefId: 'post-bp',
          type: 'rest',
        }],
      },
      clickActionId: 'register',
      label: 'Register blueprint',
    }, [{ allowed: true, id: 'post-bp', path: '/call?apiVersion=v1&resource=configmaps&name=-&namespace=krateo-system', payload: { apiVersion: 'v1', kind: 'ConfigMap', metadata: { name: 'bp', namespace: 'krateo-system' } }, verb: 'POST' }]),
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
    if (request.method() === 'POST' && url.pathname.endsWith('/call') && url.searchParams.get('resource') !== 'configmaps') {
      return route.fulfill({ body: '{}', contentType: 'application/json', status: 201 })
    }
    if (request.method() === 'POST' && url.pathname.endsWith('/call')) {
      writes.push(`${url.pathname}${url.search}`)
      const code = statuses[Math.min(writes.length - 1, statuses.length - 1)]
      return route.fulfill({ body: JSON.stringify({ apiVersion: 'v1', code, kind: 'Status', message: `refused with ${code}`, reason: code === 409 ? 'AlreadyExists' : 'NotFound', status: 'Failure' }), contentType: 'application/json', status: code })
    }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  return writes
}

const press = async (page: Page) => {
  await page.getByRole('button', { name: 'Register blueprint' }).click()
  // A write asks first: wait for the confirmation, and confirm it.
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ timeout: 3000 })
  await dialog.getByRole('button', { name: /confirm|ok|apply|create|send|register/i }).last().click()
}

test('each refusal is worded by what it was, the platform\'s words stay behind Details', async ({ page }) => {
  const writes = await open(page, [409, 404])
  await press(page)
  await expect.poll(() => writes.length).toBe(1)
  await expect(page.getByTestId('plain-refusal')).toContainText('A blueprint with that name is already registered.')
  await page.getByRole('button', { name: 'Details' }).click()
  await expect(page.getByText('refused with 409')).toBeVisible()

  await press(page)
  await expect.poll(() => writes.length).toBe(2)
  await expect(page.getByText('That blueprint no longer exists.')).toBeVisible()
})

test('a status no case names keeps the standard sentence', async ({ page }) => {
  const writes = await open(page, [500])
  await press(page)
  await expect.poll(() => writes.length).toBe(1)
  await expect(page.getByTestId('plain-refusal')).toBeVisible()
  await expect(page.getByTestId('plain-refusal')).not.toContainText('already registered')
  await expect(page.getByTestId('plain-refusal')).not.toContainText('no longer exists')
})
