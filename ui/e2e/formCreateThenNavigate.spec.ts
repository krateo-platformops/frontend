/**
 * A FORM THAT CREATES AND THEN NAVIGATES: THE PAGE DOES NOT ASK WHETHER TO LEAVE WHAT IT HAS JUST CREATED.
 *
 * The shape of the blueprint install page: two typed fields, a POST, and an `onSuccessNavigateTo`. The write is accepted,
 * the app then reads every widget again (useHandleActions invalidates them before it navigates) and the form's next answer
 * has its starting values again, empty. That re-seed was compared with the values just sent, so the page asked "Leave without
 * creating?" and stayed. The mock answers the widget with the typed-over defaults the first time and empty ones after the write.
 *
 * Signed in; every other backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const CREATE = '/call?apiVersion=core.krateo.io%2Fv1alpha1&resource=compositiondefinitions&name=golden-path&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

// `after`: what the form's next answer holds once the write is made. `empty` = its starting values changed; `defaults` = the very same
// answer again (the form is then not re-seeded at all, so nothing was ever asked: the run on the unfixed code shows it). `slowMs` = how long
// that next answer takes (the install page was seen waiting about 1.5 s before it navigated).
interface Shape { after?: 'defaults' | 'empty'; failWrite?: boolean; slowMs?: number }
const DEFAULTS = { url: 'oci://registry.example/charts/golden-path', version: '0.1.0' }
const open = async (page: Page, { after = 'empty', failWrite = false, slowMs = 0 }: Shape = {}) => {
  const snowplow = 'http://localhost:4174/sp'
  let written = false
  const form = () => widget('Form', 'install', {
    actions: { rest: [{ headers: ['Content-Type: application/json'], id: 'create', onSuccessNavigateTo: '/blueprints/krateo-system/golden-path', resourceRefId: 'create-ref', type: 'rest' }] },
    buttonConfig: { primary: { label: 'Install blueprint' }, secondary: { label: 'Cancel', navigateTo: '/marketplace' } },
    initialValues: written && after === 'empty' ? { url: '', version: '' } : DEFAULTS,
    layout: 'vertical',
    stringSchema: '{"type":"object","required":["url","version"],"properties":{"url":{"type":"string","title":"Chart URL"},"version":{"type":"string","title":"Chart version"}}}',
    submitActionId: 'create',
  }, [{ allowed: true, id: 'create-ref', path: CREATE, payload: {}, verb: 'POST' }])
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
  await page.route('**/sp/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const name = url.searchParams.get('name') ?? ''
    if (request.method() === 'POST' && url.searchParams.get('resource') === 'compositiondefinitions' && failWrite) {
      return route.fulfill({ body: JSON.stringify({ code: 500, message: 'the cluster refused', status: 'Failure' }), contentType: 'application/json', status: 500 })
    }
    if (request.method() === 'POST' && url.searchParams.get('resource') === 'compositiondefinitions') {
      written = true
      return route.fulfill({ body: JSON.stringify({ apiVersion: 'core.krateo.io/v1alpha1', kind: 'CompositionDefinition', metadata: { name: 'golden-path', namespace: 'krateo-system' } }), contentType: 'application/json', status: 201 })
    }
    if (written && name === 'install' && slowMs) {
      await new Promise((resolve) => {
        setTimeout(resolve, slowMs)
      })
    }
    const shell = widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=install&namespace=krateo-system`, payload: {}, verb: 'GET' }])
    const bodies: Record<string, unknown> = { 'app-shell': shell, install: form() }
    const body = bodies[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await page.getByLabel('Chart URL').fill('oci://registry.example/charts/golden-path-2')
  await page.getByLabel('Chart version').fill('0.2.0')
}

// Every write passes the confirmation of what it will create (hooks/confirmModalProps): the person presses Install, then confirms.
const install = async (page: Page) => {
  await page.getByRole('button', { name: 'Install blueprint' }).click()
  await page.locator('.ant-modal-confirm-btns .ant-btn-primary').click()
}

test('creating, then the page navigates on: nothing is asked about what was just created', async ({ page }) => {
  await open(page)
  await install(page)
  await expect(page).toHaveURL(/\/blueprints\/krateo-system\/golden-path$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the next answer takes 1.5 s and has other starting values: still nothing is asked', async ({ page }) => {
  await open(page, { slowMs: 1500 })
  await install(page)
  await expect(page).toHaveURL(/\/blueprints\/krateo-system\/golden-path$/, { timeout: 15_000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('CONTROL: a write that failed keeps what was typed, and leaving asks', async ({ page }) => {
  await open(page, { failWrite: true })
  await install(page)
  await expect(page).not.toHaveURL(/golden-path$/)
  // Two buttons on this page are named Cancel (the run showed it); the first is used.
  await page.getByRole('button', { name: 'Cancel' }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
})
