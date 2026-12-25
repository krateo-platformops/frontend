/**
 * A PUBLIC page taller than the screen scrolls, and a refused submit brings the first invalid
 * field into view.
 *
 * html, body and #root are `overflow: hidden` (index.css) because the signed-in shell scrolls its
 * own content. A public page lives outside the shell, so unless the page is its own scroll
 * container, whatever sits below the fold is unreachable by the wheel. This loads the built app
 * in Chromium and scrolls with the wheel, as a person would; programmatic scrolling would hide
 * the bug, since `scrollIntoView` reaches a clipped element.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

/* The public-pages chart's request-access page (portal helm/public-pages): a vertical Flex of a
   Card holding the Form, and a Markdown sign-in line. The Form is the chart's, with a shorter
   country list. */
const COUNTRIES = [['IT', 'Italy'], ['FR', 'France'], ['DE', 'Germany'], ['ES', 'Spain'], ['US', 'United States']]
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})
/* eslint-disable sort-keys/sort-keys-fix -- the property order is the order the form draws the fields, copied from helm/public-pages (consent last, under useCase) */
const stringSchema = JSON.stringify({
  properties: {
    firstName: { title: 'First name', type: 'string' },
    lastName: { title: 'Last name', type: 'string' },
    email: { title: 'Email', type: 'string' },
    company: { title: 'Company', type: 'string' },
    country: { enum: COUNTRIES.map(([code]) => code), oneOf: COUNTRIES.map(([code, title]) => ({ const: code, title })), title: 'Country', type: 'string' },
    phone: { title: 'Phone', type: 'string' },
    useCase: { title: 'What would you like to use it for?', type: 'string' },
    consentProcessing: { title: 'I agree that Example S.r.l. processes the details in this form to review my request for access, to create my account if it is approved, and to contact me about it. See the privacy policy.', type: 'boolean' },
    consentNewsletter: { title: 'Send me occasional product news.', type: 'boolean' },
  },
  required: ['firstName', 'lastName', 'email', 'company', 'country', 'useCase', 'consentProcessing'],
  type: 'object',
})
/* eslint-enable sort-keys/sort-keys-fix */

const fixtures: Record<string, unknown> = {
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards', 'markdowns'], gap: 'middle', items: [{ resourceRefId: 'request-access-card' }, { resourceRefId: 'request-access-sign-in' }], vertical: true }, [
    ref('request-access-card', 'cards', 'request-access-card'),
    ref('request-access-sign-in', 'markdowns', 'request-access-sign-in'),
  ]),
  'request-access': widget('Form', 'request-access', {
    buttonConfig: { primary: { block: true, label: 'Request access', size: 'large' }, secondary: { hidden: true } },
    checkboxes: [
      { link: { href: 'https://example.com/privacy', text: 'privacy policy' }, name: 'consentProcessing', requiredMessage: 'Please agree to the processing of your details; we can’t review a request without it.' },
      { hideOptionalMark: true, name: 'consentNewsletter' },
    ],
    fieldHelp: [{ name: 'phone', text: 'Start with + and your country code. Spaces are fine.' }],
    layout: 'vertical',
    requiredMark: 'optional',
    size: 'large',
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'info', title: 'Check your inbox' }, when: { status: [202] } }] },
    textareas: [{ name: 'useCase', rows: 3 }],
    title: 'Request access',
    validationMessages: [{ name: 'firstName', requiredMessage: 'Enter your first name.' }],
  }),
  'request-access-card': widget('Card', 'request-access-card', { allowedResources: ['forms'], items: [{ resourceRefId: 'request-access' }], variant: 'outlined' }, [ref('request-access', 'forms', 'request-access')]),
  'request-access-sign-in': widget('Markdown', 'request-access-sign-in', { markdown: 'Already have an account? [Sign in](/login)' }),
}

const open = async (page: Page) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, PUBLIC_POST_PATHS: '/request-access/api/v1/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/request-access')
  await expect(page.getByLabel('First name')).toBeVisible()
}

/** Whether a person can SEE and reach the element: inside the screen and not under anything else
 *  (the form's action bar is sticky, and covers whatever sits behind it). */
const inView = (_page: Page, locator: ReturnType<Page['locator']>) => locator.evaluate((element) => {
  const box = element.getBoundingClientRect()
  if (box.top < 0 || box.bottom > window.innerHeight) { return false }
  const hit = document.elementFromPoint(box.left + Math.min(box.width / 2, 40), box.top + box.height / 2)
  return !!hit && element.contains(hit)
})

for (const [name, viewport] of [['desktop 1512x857', { height: 857, width: 1512 }], ['phone 390x700', { height: 700, width: 390 }], ['phone 390x844', { height: 844, width: 390 }]] as const) {
  test.describe(name, () => {
    test.use({ viewport })

    test('the wheel over the form reaches the consent checkbox', async ({ page }) => {
      await open(page)
      const consent = page.locator('label').filter({ hasText: /I agree that Example/ })
      await page.getByLabel('First name').hover()
      // One wheel step per poll, as a person would, until the consent is in view and reachable.
      const wheelUntilInView = async () => {
        if (!(await inView(page, consent))) { await page.mouse.wheel(0, 300) }
        return inView(page, consent)
      }
      await expect.poll(wheelUntilInView, { intervals: [100], timeout: 10000 }).toBe(true)
      await consent.click()
      await expect(page.getByRole('checkbox', { name: /I agree that Example/ })).toBeChecked()
    })

    test('a refused submit scrolls the first invalid field into view with its error', async ({ page }) => {
      await open(page)
      // Everything required is filled except the consent, the LAST field: the one that is invalid
      // is below the fold, and a submit that does not bring it into view looks like nothing happened.
      await page.getByLabel('First name').fill('Ada')
      await page.getByLabel('Last name').fill('Lovelace')
      await page.getByLabel('Email').fill('ada@example.com')
      await page.getByLabel('Company').fill('Analytical')
      await page.getByLabel('Country').click()
      await page.getByTitle('Italy').click()
      await page.getByLabel(/What would you like/).fill('Try it')
      const submit = page.getByRole('button', { name: 'Request access' })
      await submit.click()
      const error = page.getByText(/Please agree to the processing/)
      await expect(error).toBeVisible()
      await expect.poll(() => inView(page, error)).toBe(true)
    })

    test('a refused submit brings the field above the action bar summary when its message was already open', async ({ page }) => {
      await open(page)
      await page.getByLabel('First name').fill('Ada')
      await page.getByLabel('Last name').fill('Lovelace')
      await page.getByLabel('Email').fill('ada@example.com')
      await page.getByLabel('Company').fill('Analytical')
      await page.getByLabel('Country').click()
      await page.getByTitle('Italy').click()
      await page.getByLabel(/What would you like/).fill('Try it')
      // The box is ticked and unticked by hand: its message is open BEFORE the submit, so at the submit the field no longer changes
      // its size, and what comes after the first scroll is the action bar's summary alone.
      const consent = page.getByRole('checkbox', { name: /I agree that Example/ })
      await consent.scrollIntoViewIfNeeded()
      await consent.check()
      await consent.uncheck()
      const error = page.getByText(/Please agree to the processing/)
      await expect(error).toBeVisible()
      await page.getByRole('button', { name: 'Request access' }).click()
      await expect.poll(() => inView(page, error)).toBe(true)
    })
  })
}

test('a refused submit leaves the page where it is when the first invalid field is already in view', async ({ page }) => {
  // Short enough that the page scrolls: the form pairs short fields two to a row (#942), so at 857 high
  // it no longer overflows and there would be no scroll position to hold. A little scroll, 40px: the page overflows by
  // little more than 60 here, and the form's own gap above its buttons is no longer doubled.
  await page.setViewportSize({ height: 600, width: 1512 })
  await open(page)
  const main = page.locator('main')
  // Scrolled a little, with the first field (First name) fully inside the screen and not covered:
  // nothing needs to move, so the page must not jump to centre the field (antd `if-needed`).
  await main.evaluate((element) => { element.scrollTop = 40 })
  await expect.poll(() => main.evaluate((element) => Math.round(element.scrollTop))).toBe(40)
  expect(await inView(page, page.getByLabel('First name'))).toBe(true)
  await page.getByRole('button', { name: 'Request access' }).click()
  await expect(page.getByText('Enter your first name.')).toBeVisible()
  await page.waitForTimeout(1000)
  const after = await main.evaluate((element) => Math.round(element.scrollTop))
  expect(Math.abs(after - 40)).toBeLessThanOrEqual(2)
})

test('the submitted POST carries every field the intake requires, with the typed values', async ({ page }) => {
  await open(page)
  await page.route('**/request-access/api/v1/requests', (route) => route.fulfill({ body: JSON.stringify({ status: 'received' }), contentType: 'application/json', status: 202 }))
  const typed = { company: 'Analytical', email: 'ada@example.com', firstName: 'Ada', lastName: 'Lovelace', phone: '+39 333 1234567', useCase: 'Try it' }
  await page.getByLabel('First name').fill(typed.firstName)
  await page.getByLabel('Last name').fill(typed.lastName)
  await page.getByLabel('Email').fill(typed.email)
  await page.getByLabel('Company').fill(typed.company)
  await page.getByLabel('Country').click()
  await page.getByTitle('Italy').click()
  await page.getByLabel('Phone').fill(typed.phone)
  await page.getByLabel(/What would you like/).fill(typed.useCase)
  await page.getByRole('checkbox', { name: /I agree that Example/ }).check()
  const sent = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/request-access/api/v1/requests'))
  await page.getByRole('button', { name: 'Request access' }).click()
  const body = (await sent).postDataJSON() as Record<string, unknown>
  expect(body.firstName, 'firstName is in the POST body').toBe(typed.firstName)
  expect(body.lastName, 'lastName is in the POST body').toBe(typed.lastName)
  expect(body.email, 'email is in the POST body').toBe(typed.email)
  expect(body.company, 'company is in the POST body').toBe(typed.company)
  expect(body.country, 'country is in the POST body').toBe('IT')
  expect(body.phone, 'phone is in the POST body').toBe(typed.phone)
  expect(body.useCase, 'useCase is in the POST body').toBe(typed.useCase)
  expect(body.consentProcessing, 'consentProcessing is in the POST body').toBe(true)
})

test('storage the browser denies does not break the public page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => { errors.push(error.message) })
  await page.addInitScript(() => {
    const deny = () => { throw new DOMException('Access to storage is not allowed from this context.', 'SecurityError') }
    Object.defineProperty(window, 'localStorage', { get: deny })
    Object.defineProperty(window, 'sessionStorage', { get: deny })
  })
  await open(page)
  expect(errors).toEqual([])
})

test('no schema key is drawn beside a title on a public page', async ({ page }) => {
  await open(page)
  await expect(page.getByText('What would you like to use it for?')).toHaveCount(1)
  await expect(page.getByText('useCase', { exact: true })).toHaveCount(0)
})

/** How far the input's top sits below the bottom of its label's text, in px. */
const labelToInput = (page: Page, id: string) => page.locator(`[id$="__${id}"]`).evaluate((input) => {
  const item = input.closest('.ant-form-item') as HTMLElement
  const name = item.querySelector('[class*="fieldName"]') as HTMLElement
  const control = item.querySelector('.ant-form-item-control') as HTMLElement
  return control.getBoundingClientRect().top - name.getBoundingClientRect().bottom
})

test('at size large each input sits right under its label (antd\'s large label height does not open a gap)', async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1280 })
  await open(page)
  const gaps = await Promise.all(['firstName', 'email', 'phone'].map(async (id) => [id, await labelToInput(page, id)] as const))
  for (const [id, gap] of gaps) { expect(gap, `${id}: label text to input`).toBeLessThanOrEqual(8) }
  // The control: the same measure FAILS when antd's large label height is back, so it can see the gap.
  await page.addStyleTag({ content: '.ant-form-large .ant-form-item .ant-form-item-label > label { height: 40px !important }' })
  expect(await labelToInput(page, 'firstName'), 'control: the measure sees the gap').toBeGreaterThan(8)
})

test.describe('a browser in Italian', () => {
  test.use({ locale: 'it-IT' })

  test('the optional mark is the portal\u2019s word, in the built program', async ({ page }) => {
    // The unit test reads the locale module under the test runner; the bundle can hold antd's CommonJS pack in another shape, and a
    // word added beside it was lost there. This reads what a visitor sees.
    await open(page)
    await expect(page.getByText('(facoltativo)').first()).toBeVisible()
    await expect(page.getByText('(opzionale)')).toHaveCount(0)
  })
})
