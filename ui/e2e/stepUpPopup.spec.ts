/**
 * The step-up code step in a real popup: the OIDC callback page, opened by the portal in a named window, hands
 * `{type, code, state}` back to its opener with postMessage to its own origin and closes itself. It exchanges
 * nothing (the verifier is in the opener's memory). A window that was named for it but lost its opener says so
 * instead of loading the portal inside itself.
 *
 * Every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const STATE = 'stepup.abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG'

const open = async (page: Page) => {
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: 'http://localhost:4174/sp/authn', EVENTS_API_BASE_URL: 'http://localhost:4174/sp/events', EVENTS_PUSH_API_BASE_URL: 'http://localhost:4174/sp/events', INIT: '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system', SNOWPLOW_API_BASE_URL: 'http://localhost:4174/sp' },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  const exchanges: string[] = []
  await page.route('**/sp/**', (route) => {
    exchanges.push(route.request().url())
    return route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 })
  })
  await page.goto('/login')
  return exchanges
}

test('the callback hands the code to the portal window, to its own origin, and closes itself', async ({ page }) => {
  const exchanges = await open(page)
  await page.evaluate(() => {
    const received: { data: unknown; origin: string }[] = [];
    (window as unknown as { received: typeof received }).received = received
    window.addEventListener('message', (event) => { received.push({ data: event.data, origin: event.origin }) })
  })

  const popupPromise = page.waitForEvent('popup')
  await page.evaluate((state) => {
    const popup = window.open('', 'krateo-stepup', 'popup=yes,width=520,height=680')
    if (popup) { popup.location.href = `/auth?code=the-code&state=${state}&kind=oidc` }
  }, STATE)
  const popup = await popupPromise
  await popup.waitForEvent('close')

  const received = await page.evaluate(() => (window as unknown as { received: { data: unknown; origin: string }[] }).received)
  expect(received).toEqual([{ data: { code: 'the-code', state: STATE, type: 'krateo-stepup' }, origin: await page.evaluate(() => window.location.origin) }])
  // The popup exchanged nothing: authn was never asked.
  expect(exchanges.filter((url) => url.includes('/oidc/stepup'))).toEqual([])
})

test('a provider that refused sends the state and the reason, no code', async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    const received: unknown[] = [];
    (window as unknown as { received: unknown[] }).received = received
    window.addEventListener('message', (event) => { received.push(event.data) })
  })
  const popupPromise = page.waitForEvent('popup')
  await page.evaluate((state) => {
    const popup = window.open('', 'krateo-stepup', 'popup=yes')
    if (popup) { popup.location.href = `/auth?error=access_denied&state=${state}&kind=oidc` }
  }, STATE)
  await (await popupPromise).waitForEvent('close')
  expect(await page.evaluate(() => (window as unknown as { received: unknown[] }).received)).toEqual([{ error: 'access_denied', state: STATE, type: 'krateo-stepup' }])
})

test('a step-up callback in a tab that was not opened by the portal is not taken for a popup', async ({ page }) => {
  await open(page)
  await page.goto(`/auth?code=the-code&state=${STATE}&kind=oidc`)
  // No saved trip in this tab: the redirect return path takes it, and the page does not say it is a lost popup.
  await expect(page.getByText('can\'t be reached any more')).toHaveCount(0)
})
