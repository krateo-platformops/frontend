/* eslint-disable no-template-curly-in-string -- `${id}` is the placeholder syntax under test */
/**
 * A GROUP'S PAGE (`/groups/{id}`): "Add person" opens in a DRAWER, or in a DIALOG, both mounted beside the page.
 * The form's `service` action names the group by the page's own `${id}`, so its one request must go to that
 * group's address, and, after moving to a second group with the shell still mounted, to the second one's.
 * Signed in; every backend is mocked with `page.route`, nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const opener = (name: string, type: 'openDrawer' | 'openModal', label: string) => widget('Button', name, {
  actions: { [type]: [{ id: 'open', resourceRefId: 'add-form', title: label, type }] },
  clickActionId: 'open',
  label,
}, [ref('add-form', 'forms', 'add-form')])

const fixtures: Record<string, unknown> = {
  'add-form': widget('Form', 'add-form', {
    actions: { service: [{ id: 'add', method: 'POST', path: '/${id}/people', payloadToOverride: [{ name: 'name', value: '${.json.name}' }], service: 'groups', type: 'service' }] },
    allowedResources: [],
    buttonConfig: { primary: { label: 'Add' }, secondary: { hidden: true } },
    layout: 'vertical',
    stringSchema: JSON.stringify({ properties: { name: { title: 'Person', type: 'string' } }, required: ['name'], type: 'object' }),
    submitActionId: 'add',
    title: 'Add person',
  }),
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'in-dialog': opener('in-dialog', 'openModal', 'Add person in a dialog'),
  'in-drawer': opener('in-drawer', 'openDrawer', 'Add person'),
  next: widget('Button', 'next', { actions: { navigate: [{ id: 'go', path: '/groups/g-2', type: 'navigate' }] }, clickActionId: 'go', label: 'Second group' }),
  'page-group': widget('Flex', 'page-group', { allowedResources: ['buttons'], items: [{ resourceRefId: 'in-drawer' }, { resourceRefId: 'in-dialog' }, { resourceRefId: 'next' }], vertical: true }, [ref('in-drawer', 'buttons', 'in-drawer'), ref('in-dialog', 'buttons', 'in-dialog'), ref('next', 'buttons', 'next')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'Group', order: 1, page: 'group', path: '/groups/{id}', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-group')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

const open = async (page: Page) => {
  const sent: { body: unknown; method: string; url: string }[] = []
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, SERVICE_ACTIONS: JSON.stringify({ groups: { prefix: '/identity/v1/groups' } }), SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    // The payload override `${.json.name}` is evaluated by snowplow's /jq: here, it answers what is typed below.
    if (new URL(route.request().url()).pathname.endsWith('/jq')) { return route.fulfill({ body: JSON.stringify('grace'), contentType: 'application/json', status: 200 }) }
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.route('**/identity/**', (route) => {
    const request = route.request()
    sent.push({ body: request.postDataJSON() as unknown, method: request.method(), url: new URL(request.url()).pathname })
    return route.fulfill({ body: JSON.stringify({ id: 'p1' }), contentType: 'application/json', status: 201 })
  })
  await page.goto('/groups/g-1')

  return sent
}

const addPerson = async (page: Page, button: string, host: string) => {
  await page.getByRole('button', { exact: true, name: button }).click()
  const form = page.locator(host)
  await form.getByRole('textbox', { name: /Person/ }).fill('grace')
  await form.getByRole('button', { exact: true, name: 'Add' }).click()
  // every change is confirmed: the confirmation dialog's last button sends it
  await page.locator('.ant-modal-confirm-btns button').last().click()
}

for (const [button, host] of [['Add person', '.ant-drawer-content-wrapper'], ['Add person in a dialog', '.ant-modal:not(.ant-modal-confirm)']]) {
  test(`"${button}" sends one request to the group on screen, and to the second group after moving there`, async ({ page }) => {
    const sent = await open(page)

    await addPerson(page, button, host)
    await expect(page.locator(host)).toBeHidden()
    expect(sent).toEqual([{ body: { name: 'grace' }, method: 'POST', url: '/identity/v1/groups/g-1/people' }])

    // the same shell, a second group
    await page.evaluate(() => { (window as unknown as { sameShell: boolean }).sameShell = true })
    await page.getByRole('button', { name: 'Second group' }).click()
    await expect(page).toHaveURL(/\/groups\/g-2$/)
    expect(await page.evaluate(() => (window as unknown as { sameShell?: boolean }).sameShell)).toBe(true)

    await addPerson(page, button, host)
    await expect(page.locator(host)).toBeHidden()
    expect(sent.map((request) => request.url)).toEqual(['/identity/v1/groups/g-1/people', '/identity/v1/groups/g-2/people'])
  })
}
