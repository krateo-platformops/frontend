/**
 * A WRITE GOES WHERE ITS BODY SAYS, AND A REFUSED WRITE SAYS SO.
 *
 * A row action's widgetDataTemplate puts the row's namespace into its payload (`metadata.namespace`).
 * The request has to target that namespace, not the one the resourcesRefs item was declared with, the
 * confirm dialog has to show the same target, and when the apiserver refuses the write (422 with a
 * Status body) the person has to be told, in the apiserver's words.
 *
 * Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const REFUSAL = 'Event "e1" is invalid: involvedObject.namespace: Invalid value: "zz-s3-ns": does not match event.namespace'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const get = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })

const open = async (page: Page, refPayload: Record<string, unknown>, rowNamespace = 'zz-s3-ns', via: 'button' | 'drawer' | 'form' = 'button') => {
  const snowplow = 'http://localhost:4174/sp'
  const writes: { body: unknown; url: string }[] = []
  const fixtures: Record<string, unknown> = {
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [get('main', via === 'form' ? 'forms' : 'buttons', via === 'drawer' ? 'opener' : 'fix')]),
    fix: via !== 'button' ? widget('Form', 'fix', {
      actions: { rest: [{ id: 'fix', payload: { apiVersion: 'v1', kind: 'Event', metadata: { name: 'e1', namespace: rowNamespace } }, resourceRefId: 'post-event', type: 'rest' }] },
      buttonConfig: { primary: { label: 'Record event' }, secondary: { hidden: true } },
      stringSchema: JSON.stringify({ properties: { note: { title: 'Note', type: 'string' } }, type: 'object' }),
      submitActionId: 'fix',
      title: 'Record an event',
    }, [{ allowed: true, id: 'post-event', path: '/call?apiVersion=v1&resource=events&name=-&namespace=krateo-system', payload: refPayload, verb: 'POST' }]) : widget('Button', 'fix', {
      actions: { rest: [{ id: 'fix', payload: { apiVersion: 'v1', kind: 'Event', metadata: { name: 'e1', namespace: rowNamespace } }, resourceRefId: 'post-event', type: 'rest' }] },
      clickActionId: 'fix',
      label: 'Record event',
    }, [{ allowed: true, id: 'post-event', path: '/call?apiVersion=v1&resource=events&name=-&namespace=krateo-system', payload: refPayload, verb: 'POST' }]),
    opener: widget('Button', 'opener', { actions: { openDrawer: [{ id: 'open', resourceRefId: 'the-form', size: 'large', title: 'Record an event', type: 'openDrawer' }] }, clickActionId: 'open', label: 'Open form' }, [get('the-form', 'forms', 'fix')]),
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
    if (request.method() === 'POST' && url.pathname.endsWith('/call') && url.searchParams.get('resource') !== 'events') {
      // The provenance record the portal keeps of a write it sent: not the write under test.
      return route.fulfill({ body: '{}', contentType: 'application/json', status: 201 })
    }
    if (request.method() === 'POST' && url.pathname.endsWith('/call')) {
      writes.push({ body: request.postDataJSON() as unknown, url: `${url.pathname}${url.search}` })
      return route.fulfill({
        body: JSON.stringify({ apiVersion: 'v1', code: 422, details: { causes: [{ field: 'involvedObject.namespace', message: 'Invalid value: "zz-s3-ns": does not match event.namespace', reason: 'FieldValueInvalid' }], kind: 'Event' }, kind: 'Status', message: REFUSAL, reason: 'Invalid', status: 'Failure' }),
        contentType: 'application/json',
        status: 422,
      })
    }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  if (via === 'drawer') { await page.getByRole('button', { name: 'Open form' }).click() }
  await page.getByRole('button', { name: 'Record event' }).click()
  return writes
}

// What the ref carries: nothing, or a payload of its own that names the namespace it was declared with.
for (const [name, refPayload] of [['a ref with no payload', {}], ['a ref whose payload names its own namespace', { metadata: { namespace: 'krateo-system' } }]] as const) {
  test(`${name}: the confirm dialog, the request and the refusal all follow the payload's namespace`, async ({ page }) => {
    const writes = await open(page, refPayload)
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // The dialog names the namespace the write will go to, the body's.
    await expect(dialog).toContainText('zz-s3-ns')
    await expect(dialog).not.toContainText('krateo-system')
    await dialog.getByRole('button', { name: /confirm|ok|apply|create|send/i }).last().click()

    await expect.poll(() => writes.length).toBe(1)
    const sent = new URL(`http://x${writes[0].url}`)
    expect(sent.searchParams.get('namespace')).toBe('zz-s3-ns')
    expect(sent.searchParams.get('resource')).toBe('events')
    expect((writes[0].body as { metadata: { namespace: string } }).metadata.namespace).toBe('zz-s3-ns')

    // The refusal is shown as one plain sentence, the apiserver's words behind Details.
    await expect(page.getByTestId('plain-refusal')).toBeVisible()
    await page.getByRole('button', { name: 'Details' }).click()
    await expect(page.getByText(REFUSAL)).toBeVisible()
  })
}

// The refusal does not depend on where the write went: a write to the namespace the ref declares, refused, is shown too.
test('a refused write is shown, in the apiserver\'s words, whatever namespace it went to', async ({ page }) => {
  const writes = await open(page, {}, 'krateo-system')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /confirm|ok|apply|create|send/i }).last().click()
  await expect.poll(() => writes.length).toBe(1)
  await page.getByRole('button', { name: 'Details' }).click()
  await expect(page.getByText(REFUSAL)).toBeVisible()
})

test('a Form submit that the apiserver refuses with a cause no field owns shows the message', async ({ page }) => {
  const writes = await open(page, {}, 'zz-s3-ns', 'form')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /confirm|ok|apply|create|send/i }).last().click()
  await expect.poll(() => writes.length).toBe(1)
  await expect(page.getByText(/does not match event\.namespace/).first()).toBeVisible()
})

test('the same Form in a Drawer: the refusal is shown there too', async ({ page }) => {
  const writes = await open(page, {}, 'zz-s3-ns', 'drawer')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /confirm|ok|apply|create|send/i }).last().click()
  await expect.poll(() => writes.length).toBe(1)
  await expect(page.getByText(/does not match event\.namespace/).first()).toBeVisible()
})

/**
 * REVOKE: a row action that DELETEs a RoleBinding in the row's namespace. The row's name and namespace are
 * the payload's `metadata` (a widgetDataTemplate fills them per row), and the ref was declared with another
 * namespace. The request names exactly that object, and so does the confirm dialog.
 */
const openRevoke = async (page: Page, refPath: string, metadata?: { name: string; namespace: string }) => {
  const snowplow = 'http://localhost:4174/sp'
  const deletes: string[] = []
  const fixtures: Record<string, unknown> = {
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [get('main', 'buttons', 'revoke')]),
    revoke: widget('Button', 'revoke', {
      actions: { rest: [{ id: 'revoke', ...(metadata ? { payload: { apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'RoleBinding', metadata } } : {}), resourceRefId: 'delete-binding', type: 'rest' }] },
      clickActionId: 'revoke',
      label: 'Revoke',
    }, [{ allowed: true, id: 'delete-binding', path: refPath, payload: {}, verb: 'DELETE' }]),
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
    if (request.method() === 'DELETE') {
      deletes.push(`${url.pathname}${url.search}`)
      return route.fulfill({ body: JSON.stringify({ kind: 'Status', status: 'Success' }), contentType: 'application/json', status: 200 })
    }
    if (request.method() === 'POST') { return route.fulfill({ body: '{}', contentType: 'application/json', status: 201 }) }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Revoke' }).click()
  return deletes
}

const RB = '/call?apiVersion=rbac.authorization.k8s.io/v1&resource=rolebindings'

test('Revoke: a DELETE with the row\'s name and namespace in its payload targets exactly that object, and the dialog names it', async ({ page }) => {
  const deletes = await openRevoke(page, `${RB}&name=-&namespace=krateo-system`, { name: 'cap-ada-viewer', namespace: 'zz-s3-ns' })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('cap-ada-viewer')
  await expect(dialog).toContainText('zz-s3-ns')
  await expect(dialog).not.toContainText('krateo-system')
  await dialog.getByRole('button', { name: /confirm|ok|apply|delete|revoke|send/i }).last().click()
  await expect.poll(() => deletes.length).toBe(1)
  const sent = new URL(`http://x${deletes[0]}`)
  expect(sent.searchParams.get('resource')).toBe('rolebindings')
  expect(sent.searchParams.get('name')).toBe('cap-ada-viewer')
  expect(sent.searchParams.get('namespace')).toBe('zz-s3-ns')
})

test('Revoke, control: a DELETE whose ref already carries the row\'s name and namespace (no payload metadata) is unchanged', async ({ page }) => {
  const deletes = await openRevoke(page, `${RB}&name=cap-bob-viewer&namespace=zz-s4-ns`)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('cap-bob-viewer')
  await expect(dialog).toContainText('zz-s4-ns')
  await dialog.getByRole('button', { name: /confirm|ok|apply|delete|revoke|send/i }).last().click()
  await expect.poll(() => deletes.length).toBe(1)
  const sent = new URL(`http://x${deletes[0]}`)
  expect(sent.searchParams.get('name')).toBe('cap-bob-viewer')
  expect(sent.searchParams.get('namespace')).toBe('zz-s4-ns')
})
