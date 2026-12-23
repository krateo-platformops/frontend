/**
 * A turn that fails or breaks off, in the Agentiko rail, in Italian: what had arrived stays, the sentence says what happened, and
 * "Riprova" asks the same question again. snowplow, the config and the agent endpoint are mocked with `page.route`; nothing leaves the machine.
 *
 * `FORM_SHOTS=<dir>` also saves pictures at 1240 and 390.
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

const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  ask: widget('Button', 'ask', { actions: { navigate: [{ id: 'ask', path: '/new?ask=help', type: 'navigate' }] }, clickActionId: 'ask', intent: 'agentiko', label: 'Ask Agentiko' }),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['buttons'], items: [{ resourceRefId: 'ask' }] }, [ref('ask', 'buttons', 'ask')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'New', order: 1, path: '/new', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page-new')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
}

const USER_LOCALE = '/call?resource=restactions&name=user-locale&namespace=krateo-system'
const QUESTION = 'Perché orders-db non è pronto?'
const PARTIAL = 'Sto controllando i Pod di orders-db e vedo che'

fixtures['user-locale'] = { status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: 'it', personal: 'it', state: 'ready' } }

type Turn = { body: string; status: number }
const sse = (events: unknown[]) => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')
/** Some of the answer, and then the stream ends with no final event and no task to resume. */
const BROKEN: Turn = { body: sse([{ id: 1, jsonrpc: '2.0', result: { kind: 'status-update', status: { message: { parts: [{ kind: 'text', text: PARTIAL }], role: 'agent' }, state: 'working' } } }]), status: 200 }
const RAW = 'LLM error: STREAM_ERROR POST "https://llm.example/v1/chat/completions": 402 Payment Required {"code":"trial_exhausted"}'
const failedEvent = { id: 1, jsonrpc: '2.0', result: { final: true, kind: 'status-update', status: { message: { parts: [{ kind: 'text', text: RAW }], role: 'agent' }, state: 'failed' }, taskId: 't' } }
const streamedEvent = { id: 1, jsonrpc: '2.0', result: { final: false, kind: 'status-update', status: { message: { metadata: { kagent_adk_partial: true }, parts: [{ kind: 'text', text: PARTIAL }], role: 'agent' }, state: 'working' }, taskId: 't' } }
/** The agent ends the task as failed: with some of the answer before it, and with none. */
const FAILED_AFTER_TEXT: Turn = { body: sse([streamedEvent, failedEvent]), status: 200 }
const FAILED_NO_TEXT: Turn = { body: sse([failedEvent]), status: 200 }
const SESSION_ENDED: Turn = { body: '', status: 401 }
const NOT_ALLOWED: Turn = { body: '', status: 403 }
const REFUSED: Turn = { body: '', status: 503 }
const ANSWERED: Turn = { body: sse([{ id: 1, jsonrpc: '2.0', result: { final: true, kind: 'status-update', status: { message: { parts: [{ kind: 'text', text: 'Il Pod è in attesa di un volume.' }], role: 'agent' }, state: 'completed' } } }]), status: 200 }

const open = async (page: Page, turns: Turn[]) => {
  const snowplow = `http://localhost:${PORT}/sp`
  const asked: string[] = []
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AGENTIKO_API_BASE_URL: `http://localhost:${PORT}/agent`, AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/agent/**', (route) => {
    if (route.request().method() === 'GET') { return route.fulfill({ body: '{}', contentType: 'application/json', status: 200 }) }
    asked.push(route.request().postData() ?? '')
    const turn = turns[Math.min(asked.length - 1, turns.length - 1)]
    return route.fulfill({ body: turn.body, contentType: 'text/event-stream', status: turn.status })
  })
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await page.locator('button[aria-pressed]').filter({ hasText: 'Agentiko' })
    .first()
    .click()
  const box = page.getByRole('textbox').last()
  await box.fill(QUESTION)
  await box.press('Enter')

  return asked
}

for (const width of [1240, 390]) {
  test.describe(`${width}px`, () => {
    test.use({ locale: 'it-IT', viewport: { height: 900, width } })

    test('the answer broke off: what arrived stays, the sentence says so, and Riprova asks the same question again', async ({ page }) => {
      const asked = await open(page, [BROKEN, ANSWERED])
      const notice = page.getByTestId('agentiko-failure')
      await expect(notice).toContainText('La risposta si è interrotta prima della fine')
      await expect(page.getByText(PARTIAL)).toBeVisible()
      await expect(notice.getByRole('button', { name: 'Riprova' })).toBeVisible()
      if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/chat-brokeoff-${width}.png` }) }
      await notice.getByRole('button', { name: 'Riprova' }).click()
      await expect(page.getByText('Il Pod è in attesa di un volume.')).toBeVisible()
      expect(asked).toHaveLength(2)
      expect(asked[1]).toContain(QUESTION)
      expect(asked[0]).toContain(QUESTION)
    })

    test('the request was refused: a sentence in Italian, nothing else lost, and Riprova', async ({ page }) => {
      const asked = await open(page, [REFUSED, ANSWERED])
      const notice = page.getByTestId('agentiko-failure')
      await expect(notice).toBeVisible()
      await expect(page.getByText(QUESTION).first()).toBeVisible()
      if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/chat-refused-${width}.png` }) }
      await notice.getByRole('button', { name: 'Riprova' }).click()
      await expect(page.getByText('Il Pod è in attesa di un volume.')).toBeVisible()
      expect(asked).toHaveLength(2)
      // the earlier notice stays as the record of what happened, with nothing left to press: only the last turn offers Riprova
      await expect(page.getByTestId('agentiko-failure')).toHaveCount(1)
      await expect(page.getByRole('button', { name: 'Riprova' })).toHaveCount(0)
    })
  })
}

for (const width of [1240, 390]) {
  test.describe(`failed task, ${width}px`, () => {
    test.use({ locale: 'it-IT', viewport: { height: 900, width } })

    for (const [name, turn, kept] of [['with text before it', FAILED_AFTER_TEXT, true], ['without text', FAILED_NO_TEXT, false]] as const) {
      test(`${name}: our sentence in Italian, never the raw error or the model's address, and Riprova`, async ({ page }) => {
        const asked = await open(page, [turn, ANSWERED])
        const notice = page.getByTestId('agentiko-failure')
        await expect(notice).toContainText('Agentiko non è riuscito a completare questa risposta')
        if (kept) { await expect(page.getByText(PARTIAL)).toBeVisible() }
        expect(await page.content()).not.toContain('llm.example')
        expect(await page.content()).not.toContain('STREAM_ERROR')
        if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/chat-failed-${kept ? 'text' : 'notext'}-${width}.png` }) }
        await notice.getByRole('button', { name: 'Riprova' }).click()
        await expect(page.getByText('Il Pod è in attesa di un volume.')).toBeVisible()
        expect(asked).toHaveLength(2)
      })
    }
  })
}

for (const width of [1240, 390]) {
  test.describe(`session ended, ${width}px`, () => {
    test.use({ locale: 'it-IT', viewport: { height: 900, width } })

    test('a turn answered 401 says the session ended and offers Accedi di nuovo, not Riprova', async ({ page }) => {
      await open(page, [SESSION_ENDED])
      const notice = page.getByTestId('agentiko-failure')
      await expect(notice).toContainText('La tua sessione non è più valida')
      await expect(notice.getByRole('button', { name: 'Accedi di nuovo' })).toBeVisible()
      await expect(notice.getByRole('button', { name: 'Riprova' })).toHaveCount(0)
      expect(await notice.textContent()).not.toContain('401')
      // one message, one button: the session ended, it is not that this user may not use Agentiko
      await expect(page.getByText('non è consentito al tuo utente')).toHaveCount(0)
      await expect(page.getByText('Non consentito')).toHaveCount(0)
      if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/chat-session-ended-${width}.png` }) }
    })
  })
}

test.describe('a real 403', () => {
  test.use({ locale: 'it-IT', viewport: { height: 900, width: 1240 } })

  test('keeps the card that says this user may not use Agentiko', async ({ page }) => {
    await open(page, [NOT_ALLOWED])
    await expect(page.getByText('Agentiko non è consentito al tuo utente').first()).toBeVisible()
  })
})
