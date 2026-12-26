/**
 * A FORM'S HIDDEN FIELDS GO WITH ITS SAVE.
 *
 * Two forms that name the object they write in a field the person never sees (`propertiesToHide`, filled by the page's
 * `initialValues`): one that changes a person's group and one that resets a password. The write must carry the name; with no
 * value from the page nothing is sent and the form says why.
 *
 * Signed in; every backend is mocked with `page.route` (`/jq` really evaluates); nothing leaves the machine.
 */
/* eslint-disable no-template-curly-in-string */
import { expect, test, type Page } from '@playwright/test'

import { answerJq } from './realJq'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const patch = (resource: string) => ({ allowed: true, id: 'write', path: `/call?apiVersion=v1&resource=${resource}&name=select-a-user&namespace=demo`, payload: {}, verb: 'PATCH' })
const action = (payloadToOverride: unknown[]) => ({ rest: [{ headers: ['Content-Type: application/merge-patch+json'], id: 'submit', ops: [{ payload: { apiVersion: 'v1' }, payloadToOverride, resourceRefId: 'write' }], resourceRefId: 'write', type: 'rest' }] })

const group = (initialValues: Record<string, unknown>) => widget('Form', 'change', {
  actions: action([
    { name: 'metadata.name', value: '${ .json.username }' },
    { name: 'spec.groups', value: '${ (.json.otherGroups // []) + [.json.group] }' },
  ]),
  buttonConfig: { primary: { label: 'Change group' } },
  initialValues,
  propertiesToHide: ['username', 'otherGroups'],
  schema: { properties: { group: { title: 'Group', type: 'string' }, otherGroups: { items: { type: 'string' }, type: 'array' }, username: { type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
}, [patch('users')])

const password = (initialValues: Record<string, unknown>) => widget('Form', 'change', {
  actions: action([
    { name: 'metadata.name', value: '${ .json.secretName }' },
    { name: 'stringData', value: '${ { (.json.secretKey): .json.password } }' },
  ]),
  buttonConfig: { primary: { label: 'Reset password' } },
  initialValues,
  propertiesToHide: ['secretName', 'secretKey'],
  schema: { properties: { password: { format: 'password', title: 'New password', type: 'string', writeOnly: true }, secretKey: { type: 'string' }, secretName: { type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
}, [patch('secrets')])

const open = async (page: Page, form: unknown) => {
  const snowplow = 'http://localhost:4174/sp'
  const writes: { body: unknown; method: string; name: string | null; namespace: string | null }[] = []
  const fixtures: Record<string, unknown> = {
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=change&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
    change: form,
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
    // The object's writes only: the dispatcher also records each one (an AuditRecord).
    if (request.method() !== 'GET' && ['accountinvitations', 'roles', 'secrets', 'things', 'users'].includes(url.searchParams.get('resource') ?? '')) {
      writes.push({ body: request.postDataJSON() as unknown, method: request.method(), name: url.searchParams.get('name'), namespace: url.searchParams.get('namespace') })
      return route.fulfill({ body: '{}', contentType: 'application/json', status: 200 })
    }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  return writes
}

/** A write asks first: confirm it. */
const confirmWrite = async (page: Page) => {
  await page.getByRole('dialog').getByRole('button').filter({ hasNotText: /cancel|details/i })
    .last()
    .click()
}

test('changing a group writes that person and keeps their other groups', async ({ page }) => {
  const writes = await open(page, group({ group: 'devs', otherGroups: ['ops'], username: 'bob' }))
  await page.getByRole('button', { name: 'Change group' }).click()
  await confirmWrite(page)
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0].name).toBe('bob')
  expect(writes[0].body).toMatchObject({ metadata: { name: 'bob' }, spec: { groups: ['ops', 'devs'] } })
})

test('resetting a password writes the Secret the page named', async ({ page }) => {
  const writes = await open(page, password({ secretKey: 'password', secretName: 'bob-password' }))
  await page.getByLabel('New password').fill('a-new-synthetic-one')
  await page.getByRole('button', { name: 'Reset password' }).click()
  await confirmWrite(page)
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0].name).toBe('bob-password')
  expect(writes[0].body).toMatchObject({ stringData: { password: 'a-new-synthetic-one' } })
})

test('with no name from the page nothing is written and the form says why', async ({ page }) => {
  const writes = await open(page, group({ group: 'devs' }))
  await page.getByRole('button', { name: 'Change group' }).click()
  await expect(page.getByText('This action needs a value that isn’t here')).toBeVisible()
  expect(writes).toHaveLength(0)
})

/** The access form's ref carries a placeholder name and no namespace: both come from the form's hidden fields. */
const access = widget('Form', 'change', {
  actions: action([
    { name: 'metadata.name', value: '${ .json.roleName }' },
    { name: 'metadata.namespace', value: '${ .json.roleNamespace }' },
    { name: 'rules', value: '${ if .json.preset == "viewer" then [{"verbs":["get"]}] else [{"verbs":["*"]}] end }' },
  ]),
  buttonConfig: { primary: { label: 'Save change' } },
  initialValues: { preset: 'editor', roleName: 'bob-viewer', roleNamespace: 'demo' },
  propertiesToHide: ['roleName', 'roleNamespace'],
  schema: { properties: { preset: { title: 'Access', type: 'string' }, roleName: { type: 'string' }, roleNamespace: { type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
}, [{ allowed: true, id: 'write', path: '/call?apiVersion=rbac.authorization.k8s.io%2Fv1&resource=roles&name=select-a-role', payload: {}, verb: 'PATCH' }])

test('changing access writes the named Role in its namespace, though the ref names neither', async ({ page }) => {
  const writes = await open(page, access)
  await page.getByRole('button', { name: 'Save change' }).click()
  await confirmWrite(page)
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toMatchObject({ name: 'bob-viewer', namespace: 'demo' })
  expect(writes[0].body).toMatchObject({ rules: [{ verbs: ['*'] }] })
})

const invitationRef = (id: string, verb: string) => ({ allowed: true, id, path: '/call?apiVersion=identity.krateo.io%2Fv1alpha1&resource=accountinvitations&namespace=demo', payload: {}, verb })
const named = (value: string) => [{ name: 'metadata.name', value }, { name: 'metadata.namespace', value: 'demo' }]
const invite = widget('Form', 'change', {
  actions: {
    rest: [
      { id: 'submit', ops: [{ payloadToOverride: named('${ .json.username }'), resourceRefId: 'create' }], resourceRefId: 'create', type: 'rest' },
      { id: 'submit-replace', ops: [{ payloadToOverride: named('${ .json.replaces }'), resourceRefId: 'delete' }, { payloadToOverride: named('${ .json.username }'), resourceRefId: 'create' }], resourceRefId: 'delete', type: 'rest' },
    ],
  },
  buttonConfig: { primary: { label: 'Send invitation' } },
  initialValues: { mode: 'replace', replaces: 'old-bob', username: 'bob' },
  propertiesToHide: ['mode', 'replaces'],
  schema: { properties: { mode: { type: 'string' }, replaces: { type: 'string' }, username: { title: 'Username', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  submitActionSelector: { default: 'submit', field: 'mode', map: { replace: 'submit-replace' } },
}, [invitationRef('create', 'POST'), invitationRef('delete', 'DELETE')])

test('replacing an invitation withdraws the old one, then sends the new one', async ({ page }) => {
  const writes = await open(page, invite)
  await page.getByRole('button', { name: 'Send invitation' }).click()
  await confirmWrite(page)
  await expect.poll(() => writes.length).toBe(2)
  expect(writes.map(({ method, name }) => [method, name])).toEqual([['DELETE', 'old-bob'], ['POST', 'bob']])
})

/** An edit of an object: what the page hides is in the object, and a save never writes it as a change. */
const edit = widget('Form', 'change', {
  actions: { rest: [{ headers: ['Content-Type: application/merge-patch+json'], id: 'submit', payloadToOverride: [{ name: 'spec', value: '${ .json }' }], resourceRefId: 'write', type: 'rest' }] },
  buttonConfig: { primary: { label: 'Save changes' } },
  initialValues: { internal: 'keep-me', size: '20Gi' },
  propertiesToHide: ['internal'],
  schema: { properties: { internal: { type: 'string' }, size: { title: 'Size', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
}, [{ allowed: true, id: 'write', path: '/call?apiVersion=v1&resource=things&name=orders&namespace=demo', payload: { apiVersion: 'v1', kind: 'Thing', metadata: { name: 'orders', namespace: 'demo' } }, verb: 'PATCH' }])

test('an edit sends only what the person changed, never a hidden value', async ({ page }) => {
  const writes = await open(page, edit)
  await page.getByLabel('Size').fill('50Gi')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await confirmWrite(page)
  await expect.poll(() => writes.length).toBe(1)
  expect(JSON.stringify(writes[0].body)).toBe('[{"op":"test","path":"/spec/size","value":"20Gi"},{"op":"add","path":"/spec/size","value":"50Gi"}]')
})

test('a create does not send a hidden field the page gave no value, so the definition’s default applies', async ({ page }) => {
  const writes = await open(page, widget('Form', 'change', {
    actions: { rest: [{ id: 'submit', payloadToOverride: [{ name: 'spec', value: '${ .json }' }], resourceRefId: 'write', type: 'rest' }] },
    buttonConfig: { primary: { label: 'Create' } },
    initialValues: { __owner: 'team' },
    propertiesToHide: ['tier'],
    schema: { properties: { size: { default: '10Gi', title: 'Size', type: 'string' }, tier: { default: 'gold', type: 'string' } }, type: 'object' },
    submitActionId: 'submit',
  }, [{ allowed: true, id: 'write', path: '/call?apiVersion=v1&resource=things&name=orders&namespace=demo', payload: { apiVersion: 'v1', kind: 'Thing', metadata: { name: 'orders', namespace: 'demo' } }, verb: 'POST' }]))
  await page.getByRole('button', { exact: true, name: 'Create' }).click()
  await confirmWrite(page)
  await expect.poll(() => writes.length).toBe(1)
  expect((writes[0].body as { spec: Record<string, unknown> }).spec).not.toHaveProperty('tier')
  expect((writes[0].body as { spec: Record<string, unknown> }).spec).toHaveProperty('size', '10Gi')
})
