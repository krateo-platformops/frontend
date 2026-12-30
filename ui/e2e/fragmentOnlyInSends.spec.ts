/**
 * THE VALUES BEHIND THE `#` OF AN ADDRESS GO ONLY INTO THE FORM'S OWN SENDS.
 *
 * A page declares the fragment keys it takes (`krateo.io/fragment-keys`) and its form names them in `bodyExtras`. Every request
 * the browser makes is recorded: exactly two carry the values, the check of the form's field and its submit. Public and signed in.
 * Every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, type Page, type Request, test } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INTAKE = '/request-access/api/v1/'
const S1 = 'SUBMISSION-behind-the-hash'
const T1 = 'TICKET-behind-the-hash'
// The values of a newer link of the same page.
const S2 = 'SUBMISSION-of-the-second-link'
const T2 = 'TICKET-of-the-second-link'

const path = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: path(resource, name), payload: {}, verb: 'GET' })
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = [], annotations: Record<string, string> = {}) => ({
  apiVersion: api,
  kind,
  metadata: { annotations, name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const bodyExtras = { submission: 's', token: 't' }
const PAGE = widget('Flex', 'page-confirm', { allowedResources: ['flexes', 'tables'], items: [{ resourceRefId: 'table' }, { resourceRefId: 'inner' }], vertical: true }, [
  ref('table', 'tables', 'confirm-table'),
  ref('inner', 'flexes', 'confirm-inner'),
], { 'krateo.io/fragment-keys': 's,t' })

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'confirm-form': widget('Form', 'confirm-form', {
    buttonConfig: { primary: { label: 'Confirm and send request' }, secondary: { hidden: true } },
    fieldChecks: [{
      answers: [{ message: '{value} is available.', validateStatus: 'success', when: { bodyField: 'status', equals: ['available'], status: [200] } }],
      bodyExtras,
      name: 'username',
      path: `${INTAKE}username-checks`,
    }],
    stringSchema: JSON.stringify({ properties: { username: { title: 'Username', type: 'string' } }, required: ['username'], type: 'object' }),
    submitPost: {
      bodyExtras,
      path: `${INTAKE}confirmations`,
      responses: [{ result: { status: 'success', title: 'Your request was sent' }, when: { bodyField: 'status', equals: ['filed'], status: [200] } }],
    },
  }),
  'confirm-inner': widget('Flex', 'confirm-inner', { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }] }, [ref('form', 'forms', 'confirm-form')]),
  'confirm-table': widget('Table', 'confirm-table', {
    columns: [{ title: 'Step', valueKey: 'step' }],
    dataSource: [[{ kind: 'jsonSchemaType', stringValue: 'Email confirmed', type: 'string', valueKey: 'step' }]],
  }),
  'page-confirm': PAGE,
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'Confirm', order: 0, path: '/confirm', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-confirm')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

interface Sent { body: string; method: string; name: string; path: string; text: string }

/** `backend.rootStatus` is read at each request, so a test can let the root answer later; `declares: false` is the same page
 * without fragment keys. The live stream says one thing and closes, and what is shown is read again when it reconnects; with `streamHeld`
 * it is asked for and stays open, as a real one does, so no read comes from it. */
const open = async (page: Page, address: string, backend: { declares?: boolean; formStatus?: number; rootStatus?: number; shell?: Promise<void>; signedIn: boolean; streamHeld?: boolean }) => {
  const sent: Sent[] = []
  const snowplow = `http://localhost:${PORT}/sp`
  // Every request the browser makes, whoever makes it.
  page.on('request', (request: Request) => {
    const url = new URL(request.url())
    const body = request.postData() ?? ''
    sent.push({ body, method: request.method(), name: url.searchParams.get('name') ?? '', path: url.pathname, text: decodeURIComponent(`${request.url()}\n${JSON.stringify(request.headers())}\n${body}`.replace(/%(?![0-9A-Fa-f]{2})/g, '%25')) })
  })
  if (backend.signedIn) {
    await page.addInitScript(() => {
      window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
    })
  }
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT: path('layouts', 'app-shell'), NAV: path('menus', 'sidebar-nav'), PUBLIC_POST_PATHS: INTAKE, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-system' },
    }),
    contentType: 'application/json',
  }))
  let events = 0
  await page.route('**/sp/**', async (route) => {
    const url = new URL(route.request().url())
    const name = url.searchParams.get('name') ?? ''
    if (url.pathname.endsWith('/export')) { return route.fulfill({ body: 'Step\nEmail confirmed\n', contentType: 'text/csv', status: 200 }) }
    if (url.pathname.endsWith('/refreshes')) {
      if (backend.streamHeld) { return undefined }
      // One event for the table on the first stream; the later ones say nothing.
      events += 1
      return route.fulfill({ body: events === 1 ? 'event: refresh\ndata: key-confirm-table\n\n' : ': nothing\n\n', contentType: 'text/event-stream', status: 200 })
    }
    if (name === 'app-shell') { await backend.shell }
    const status = { 'confirm-form': backend.formStatus, 'page-confirm': backend.rootStatus }[name] ?? 200
    const pageRoot = backend.declares === false ? { ...PAGE, metadata: { ...PAGE.metadata, annotations: {} } } : PAGE
    const answer = name === 'page-confirm' ? pageRoot : fixtures[name]
    const body = status === 200 ? answer : undefined
    return route.fulfill({
      body: JSON.stringify(body ?? { message: 'no' }),
      contentType: 'application/json',
      headers: { 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': `key-${name}` },
      status: body || status !== 200 ? status : 404,
    })
  })
  await page.route(`**${INTAKE}**`, (route) => route.fulfill({
    body: JSON.stringify({ status: route.request().url().endsWith('username-checks') ? 'available' : 'filed' }), contentType: 'application/json', status: 200,
  }))
  await page.goto(address)
  return sent
}

/** The paths of the requests that carry one of the values, anywhere: address, headers or body. */
const carriers = (sent: Sent[], values = [S1, T1, S2, T2]) => sent.filter(({ text }) => values.some((value) => text.includes(value))).map(({ method, path: at }) => `${method} ${at}`)
const readsOf = (sent: Sent[], name: string) => sent.filter((one) => one.name === name && one.path.includes('/call'))
const hashOf = (page: Page) => page.evaluate(() => window.location.hash)
const nameField = (page: Page) => page.getByRole('textbox', { name: 'Username' })
const sendForm = async (page: Page) => {
  await nameField(page).fill('ada-lovelace')
  await nameField(page).blur()
  await expect(page.getByText('ada-lovelace is available.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirm and send request' }).click()
  await expect(page.getByText('Your request was sent')).toBeVisible()
}
/** Both sends of the form carry the second link's values, and nothing carries the first link's. */
const expectSecondLinkOnly = (sent: Sent[]) => {
  expect(carriers(sent, [S1, T1]), 'the first link').toEqual([])
  expect(carriers(sent, [S2, T2]), 'the second link').toEqual([`POST ${INTAKE}username-checks`, `POST ${INTAKE}confirmations`])
  for (const { body } of sent.filter(({ path: at }) => at.startsWith(INTAKE))) {
    expect(JSON.parse(body)).toMatchObject({ submission: S2, token: T2 })
  }
}
const DRAWN = ['page-confirm', 'confirm-table', 'confirm-inner', 'confirm-form']

for (const signedIn of [false, true]) {
  const address = signedIn ? '/confirm' : '/public/confirm'

  test.describe(signedIn ? 'a signed-in page' : 'a public page', () => {
    test('the values are in the two sends of the form and in no other request; every read is an ordinary one', async ({ page }) => {
      const sent = await open(page, `${address}#s=${S1}&t=${T1}`, { signedIn })
      await expect(page.getByText('Email confirmed')).toBeVisible()
      const field = page.getByRole('textbox', { name: 'Username' })
      await expect(field).toBeVisible()
      await expect.poll(() => page.evaluate(() => window.location.hash), { message: 'the address is cleaned' }).toBe('')

      // The export of the table, a read of its own.
      await page.getByRole('button', { name: 'Export' }).first().click()
      const download = page.waitForEvent('download')
      await page.getByRole('menuitem', { name: /csv/i }).click()
      await download

      if (signedIn) {
        // The list of live parts was sent, and its event renewed the table.
        await expect.poll(() => sent.some(({ path: at }) => at.endsWith('/refreshes')), { message: 'the live list' }).toBe(true)
        await expect.poll(() => readsOf(sent, 'confirm-table').length, { message: 'the renewal' }).toBeGreaterThan(1)
      }
      expect(carriers(sent), 'before the form sends anything').toEqual([])

      await field.fill('ada-lovelace')
      await field.blur()
      await expect(page.getByText('ada-lovelace is available.')).toBeVisible()
      await page.getByRole('button', { name: 'Confirm and send request' }).click()
      await expect(page.getByText('Your request was sent')).toBeVisible()

      expect(carriers(sent)).toEqual([`POST ${INTAKE}username-checks`, `POST ${INTAKE}confirmations`])
      for (const { body } of sent.filter(({ path: at }) => at.startsWith(INTAKE))) {
        expect(JSON.parse(body)).toMatchObject({ submission: S1, token: T1, username: 'ada-lovelace' })
      }
      for (const name of DRAWN) {
        const reads = readsOf(sent, name)
        expect(reads.length, name).toBeGreaterThan(0)
        expect(reads.filter(({ method, path: at }) => method !== 'GET' || !at.endsWith('/call')), name).toEqual([])
      }
    })

    test('a root that is refused: the address is cleaned, and no request carries the values', async ({ page }) => {
      const sent = await open(page, `${address}#s=${S1}&t=${T1}`, { rootStatus: 403, signedIn })
      await expect.poll(() => readsOf(sent, 'page-confirm').length).toBeGreaterThan(0)
      await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('')
      await page.waitForLoadState('networkidle')
      expect(sent.length).toBeGreaterThan(3)
      expect(carriers(sent)).toEqual([])
    })

    test('a root that answers only after Retry: its reads carry nothing, and the form still sends the values', async ({ page }) => {
      const backend = { rootStatus: 503, signedIn }
      const sent = await open(page, `${address}#s=${S1}&t=${T1}`, backend)
      // A 503 is retried with growing pauses before the page says so.
      const retry = page.getByRole('button', { name: 'Retry' }).first()
      await expect(retry).toBeVisible({ timeout: 20_000 })
      expect(carriers(sent)).toEqual([])
      backend.rootStatus = 200
      await retry.click()
      const field = page.getByRole('textbox', { name: 'Username' })
      await expect(field).toBeVisible()
      expect(carriers(sent), 'before the form sends anything').toEqual([])
      await field.fill('ada-lovelace')
      await field.blur()
      await expect(page.getByText('ada-lovelace is available.')).toBeVisible()
      await page.getByRole('button', { name: 'Confirm and send request' }).click()
      await expect(page.getByText('Your request was sent')).toBeVisible()
      expect(carriers(sent)).toEqual([`POST ${INTAKE}username-checks`, `POST ${INTAKE}confirmations`])
    })
  })
}

for (const signedIn of [false, true]) {
  const address = signedIn ? '/confirm' : '/public/confirm'
  const first = `${address}#s=${S1}&t=${T1}`
  const second = `${address}#s=${S2}&t=${T2}`

  test.describe(`a newer link of the same page, in the same tab, ${signedIn ? 'signed in' : 'public'}`, () => {
    test('the page starts again: the form is empty, its sends carry the new values only, and the address is cleaned', async ({ page }) => {
      const sent = await open(page, first, { signedIn })
      await nameField(page).fill('typed-under-the-first-link')
      await expect.poll(() => hashOf(page)).toBe('')
      await page.goto(second)
      await expect(nameField(page)).toHaveValue('')
      await expect.poll(() => hashOf(page), { message: 'the address is cleaned again' }).toBe('')
      // The first form may have checked its name when it went; from here on only the new form sends.
      expect(carriers(sent).filter((at) => at !== `POST ${INTAKE}username-checks`), 'no read').toEqual([])
      sent.length = 0
      await sendForm(page)
      expectSecondLinkOnly(sent)
    })

    test('after the form was sent, a newer link gives a new form', async ({ page }) => {
      const sent = await open(page, first, { signedIn })
      await sendForm(page)
      sent.length = 0
      await page.goto(second)
      await expect(nameField(page)).toHaveValue('')
      await sendForm(page)
      expectSecondLinkOnly(sent)
      expect(await hashOf(page)).toBe('')
    })

    // Signed in, a 401 is the session's matter, not the page's.
    for (const rootStatus of signedIn ? [403, 503] : [401, 403, 503]) {
      test(`the first opening was answered ${rootStatus}: the newer link gets its own try`, async ({ page }) => {
        const backend = { rootStatus, signedIn }
        const sent = await open(page, first, backend)
        // Cleaned once the root has failed for good; a 503 is retried with growing pauses first.
        await expect.poll(() => hashOf(page), { timeout: 20_000 }).toBe('')
        backend.rootStatus = 200
        await page.goto(second)
        await expect(nameField(page)).toBeVisible()
        await expect.poll(() => hashOf(page)).toBe('')
        await sendForm(page)
        expectSecondLinkOnly(sent)
      })
    }

    test('an anchor starts nothing again: what was typed stays, and so does the anchor', async ({ page }) => {
      const sent = await open(page, first, { signedIn, streamHeld: true })
      await nameField(page).fill('ada')
      await expect.poll(() => hashOf(page)).toBe('')
      await nameField(page).evaluate((node) => { node.setAttribute('data-same-node', '') })
      /* eslint-disable no-await-in-loop -- one address after the other, in one tab */
      for (const hash of ['#section', '#other=1']) {
        await page.goto(`${address}${hash}`)
        // Nothing may happen, so there is nothing to wait for but time.
        await page.waitForTimeout(1500)
        await expect(page.locator('[data-same-node]')).toHaveValue('ada')
        expect(await hashOf(page)).toBe(hash)
      }
      /* eslint-enable no-await-in-loop */
      expect(readsOf(sent, 'page-confirm')).toHaveLength(1)
    })

    test('a page that declares no keys starts nothing again', async ({ page }) => {
      const sent = await open(page, first, { declares: false, signedIn, streamHeld: true })
      await nameField(page).fill('ada')
      await nameField(page).evaluate((node) => { node.setAttribute('data-same-node', '') })
      await page.goto(second)
      await page.waitForTimeout(1500)
      await expect(page.locator('[data-same-node]')).toHaveValue('ada')
      expect(await hashOf(page)).toBe(`#s=${S2}&t=${T2}`)
      expect(readsOf(sent, 'page-confirm')).toHaveLength(1)
    })
  })
}

test.describe('a public page that says it is not enabled or not public shows a clean address', () => {
  const link = `/public/confirm#s=${S1}&t=${T1}&other=1`

  test('the root answered 401', async ({ page }) => {
    const sent = await open(page, link, { rootStatus: 401, signedIn: false })
    await expect(page.getByText('Public pages aren’t enabled on this installation')).toBeVisible()
    await expect.poll(() => hashOf(page)).toBe('')
    expect(carriers(sent)).toEqual([])
  })

  test('a part of the page answered 401', async ({ page }) => {
    const sent = await open(page, link, { formStatus: 401, signedIn: false })
    await expect(page.getByText('Public pages aren’t enabled on this installation')).toBeVisible()
    await expect.poll(() => hashOf(page)).toBe('')
    expect(carriers(sent)).toEqual([])
  })

  test('an address that names no page, and a newer link of it', async ({ page }) => {
    const sent = await open(page, `/public/Not_A_Slug#s=${S1}&t=${T1}`, { signedIn: false })
    await expect(page.getByText('This page isn’t public')).toBeVisible()
    await expect.poll(() => hashOf(page)).toBe('')
    await page.goto(`/public/Not_A_Slug#s=${S2}&t=${T2}`)
    await expect.poll(() => hashOf(page)).toBe('')
    expect(carriers(sent)).toEqual([])
  })
})

test('the reads started by the menu\'s answer, before the shell is drawn, carry nothing, and the page makes no second one', async ({ page }) => {
  let letShellThrough: () => void = () => undefined
  const shell = new Promise<void>((resolve) => { letShellThrough = resolve })
  const sent = await open(page, `/confirm#s=${S1}&t=${T1}`, { shell, signedIn: true })
  // The shell is held back, so nothing is drawn: these reads are the ones started ahead.
  for (const name of DRAWN) {
    // eslint-disable-next-line no-await-in-loop -- one part after the other
    await expect.poll(() => readsOf(sent, name).length, { message: `${name} is read ahead` }).toBe(1)
  }
  expect(carriers(sent)).toEqual([])
  letShellThrough()
  await expect(page.getByRole('textbox', { name: 'Username' })).toBeVisible()
  expect(readsOf(sent, 'confirm-form').map(({ method, path: at }) => `${method} ${at}`), 'the page finds the read under its own key').toEqual(['GET /sp/call'])
  expect(carriers(sent)).toEqual([])
})
