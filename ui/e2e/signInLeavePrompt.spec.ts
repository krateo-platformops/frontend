/**
 * A changed form of the earlier person must not be able to hold back the load for the new one.
 *
 * The form asks the browser "Leave this page?" while it holds changes. When ANOTHER person signs in (in another tab, or in the sign-in
 * window over the page) the tab is loaded again for them; if that question appeared, "Stay" would leave the first person's filled form
 * in front of the second. No dialog may appear, the form is gone, and the page is the new person's. The signed-in session is mocked
 * with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const PORTAL = 'http://localhost:4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const ADA = { accessToken: 'ada-token', groups: [], user: { avatarURL: '', displayName: 'Ada Lovelace', username: 'ada' } }
const GRACE = { accessToken: 'grace-token', groups: [], user: { avatarURL: '', displayName: 'Grace Hopper', username: 'grace' } }
const STARTING_URL = 'oci://registry.example/charts/golden-path'
const TYPED_URL = 'oci://registry.example/charts/ADA-TYPED-THIS'

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=install&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
  install: widget('Form', 'install', {
    buttonConfig: { primary: { label: 'Install blueprint' }, secondary: { hidden: true } },
    initialValues: { url: STARTING_URL },
    layout: 'vertical',
    stringSchema: '{"type":"object","properties":{"url":{"type":"string","title":"Chart URL"}}}',
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'info', title: 'Done' }, when: { status: [202] } }] },
  }),
}

const mockBackend = async (page: Page) => {
  await page.route('**/sp/**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const body = fixtures[name]

    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT, SNOWPLOW_API_BASE_URL: `${PORTAL}/sp` },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/authn/strategies', (route) => route.fulfill({ body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), contentType: 'application/json' }))
  await page.route('**/sp/authn/basic/login', (route) => route.fulfill({ body: JSON.stringify(GRACE), contentType: 'application/json' }))
}

/** Ada's tab with her form changed. Any dialog is recorded and dismissed ("Stay"), so a prompt that appears is seen and does its harm. */
const adaWithChangedForm = async (page: Page): Promise<string[]> => {
  const dialogs: string[] = []
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type())
    void dialog.dismiss()
  })
  await mockBackend(page)
  await page.addInitScript((ada) => {
    if (window.localStorage.getItem('K_user') === null) { window.localStorage.setItem('K_user', JSON.stringify(ada)) }
  }, ADA)
  await page.goto('/')
  await page.getByLabel('Chart URL').fill(TYPED_URL)
  await expect(page.getByLabel('Chart URL')).toHaveValue(TYPED_URL)

  return dialogs
}

const signedInAs = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username)

test('Grace signs in in another tab: Ada’s tab is loaded again with no question, and her form is gone', async ({ context }) => {
  const ada = await context.newPage()
  const dialogs = await adaWithChangedForm(ada)

  const other = await context.newPage()
  await mockBackend(other)
  await other.goto('/login')
  await other.getByLabel('Username').fill('grace')
  await other.getByLabel('Password').fill('pw')
  await other.getByRole('button', { name: /sign in/i }).click()

  await expect.poll(() => ada.getByLabel('Chart URL').inputValue().catch(() => 'loading'), { timeout: 15000 }).toBe(STARTING_URL)
  expect(dialogs).toEqual([])
  expect(await signedInAs(ada)).toBe('grace')
})

test('Grace signs in in the window over Ada’s changed form: no question, the form is gone, the page is Grace’s', async ({ page }) => {
  const dialogs = await adaWithChangedForm(page)
  await page.evaluate(() => { window.dispatchEvent(new CustomEvent('openSessionResume', { detail: { action: 'reauthenticate', reason: 'TokenExpired' } })) })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Password').fill('pw')
  await dialog.getByRole('button', { name: /sign in/i }).click()

  await expect.poll(() => page.getByLabel('Chart URL').inputValue().catch(() => 'loading'), { timeout: 15000 }).toBe(STARTING_URL)
  expect(dialogs).toEqual([])
  expect(await signedInAs(page)).toBe('grace')
})

test('the same person leaving a changed form is still asked by the browser', async ({ page }) => {
  const dialogs = await adaWithChangedForm(page)
  await page.evaluate(() => { window.location.reload() })
  await expect.poll(() => dialogs.length).toBe(1)
  expect(dialogs).toEqual(['beforeunload'])
})
