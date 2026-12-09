/**
 * A visitor who is not signed in gets their BROWSER's language on a route outside the shell.
 *
 * Chromium is opened with an Italian locale (`navigator.languages` is `['it-IT']`), and a public page
 * whose root answers 401 shows the catalog sentence "public pages are off here". Nothing is stored and
 * nothing leaves the machine: the config and snowplow are mocked with `page.route`.
 */
import { expect, test, type Page } from '@playwright/test'

import itCatalog from '../src/i18n/it.json' with { type: 'json' }

const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const mockBackend = async (page: Page) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ code: 401, kind: 'Status', status: 'Failure' }), contentType: 'application/json', status: 401 }))
}

test.describe('an Italian browser', () => {
  test.use({ locale: 'it-IT' })

  test('reads a public page in Italian', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/public/demo')
    await expect(page.getByText(itCatalog['app.common.widget-states.public.serving-off.title'])).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'it')
    // The browser's choice is not kept anywhere: no storage key names a language.
    const keys = await page.evaluate(() => [...Object.keys(window.localStorage), ...Object.keys(window.sessionStorage)])
    expect(keys.filter((key) => /lang|locale/i.test(key))).toEqual([])
  })
})

test.describe('a browser in a language the portal does not have', () => {
  test.use({ locale: 'fr-FR' })

  test('reads a public page in English', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/public/demo')
    await expect(page.getByText("Public pages aren't enabled on this installation")).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })
})
