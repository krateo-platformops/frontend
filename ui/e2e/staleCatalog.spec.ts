/**
 * A tab that was open when the portal was rolled asks for a language file whose hashed name no longer exists: the page reloads ONCE to
 * pick up the new build, and never in a loop (utils/staleChunkReload.ts, the guard is kept per file in sessionStorage).
 *
 * The Italian catalog is a file of its own (src/i18n/catalogFiles.ts), so this is the case a visitor meets when they choose Italian on
 * the sign-in page after a roll. "The new version is served" is made the way the server would: the old file answers 404.
 * Everything the page talks to is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test } from '@playwright/test'

test('a language file that is gone reloads the page once, and not again', async ({ page }) => {
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: 'http://localhost:9/authn', EVENTS_API_BASE_URL: 'http://localhost:9/events', INIT: '/call?x=1', SNOWPLOW_API_BASE_URL: 'http://localhost:9/sp' },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system' },
    }),
    contentType: 'application/json',
  }))
  await page.route('http://localhost:9/**', (route) => route.fulfill({ body: '{}', contentType: 'application/json', status: 404 }))

  let documentLoads = 0
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) { documentLoads += 1 }
  })

  await page.goto('/login')
  const language = page.getByRole('combobox', { name: 'Language' })
  await expect(language).toBeVisible()
  expect(documentLoads).toBe(1)

  // The roll: from here on the Italian file of the build this tab runs does not exist any more.
  await page.route('**/assets/it-*.js', (route) => route.fulfill({ body: 'not found', contentType: 'text/plain', status: 404 }))
  await language.click()
  await page.getByTitle('Italiano').click()

  await expect.poll(() => documentLoads, { message: 'the page reloads once' }).toBe(2)
  await expect(page.getByRole('combobox', { name: 'Language' })).toBeVisible()
  // Not a loop: after the reload the same missing file is asked for again (the choice was kept) and the page stays.
  await page.waitForTimeout(2000)
  expect(documentLoads).toBe(2)
})
