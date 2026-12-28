/**
 * The small sign-in window, opened with the features the portal gives it (utils/popupFeatures), can be scrolled to the bottom of a page taller than
 * itself: the window is as tall as the cap allows, and what is below it is reached by scrolling, down to the last element. A real browser; the page
 * the window shows is a stand-in served by `page.route`, nothing leaves the machine.
 */
import { expect, test } from '@playwright/test'

import { POPUP_MAX_HEIGHT, popupFeatures } from '../src/utils/popupFeatures'

const PAGE_HEIGHT = 1700
const ORIGIN = 'http://sign-in.test'

test('the window opened with the portal\'s features scrolls to the bottom of a taller page', async ({ browser }) => {
  // A screen tall enough for the cap to be what limits the window.
  const context = await browser.newContext({ screen: { height: 1400, width: 1920 }, viewport: { height: 900, width: 1240 } })
  const page = await context.newPage()
  await context.route(`${ORIGIN}/**`, (route) => route.fulfill({
    body: route.request().url().endsWith('/tall')
      ? `<!doctype html><body style="margin:0"><div style="height:${PAGE_HEIGHT - 60}px"></div><button id="last" style="display:block;height:60px;width:200px">Last</button></body>`
      : '<!doctype html><body>opener</body>',
    contentType: 'text/html',
  }))
  await page.goto(`${ORIGIN}/opener`)
  const features = popupFeatures(await page.evaluate(() => window.screen.availHeight))
  expect(features).toBe(`popup=yes,width=520,height=${POPUP_MAX_HEIGHT}`)

  const opened = page.waitForEvent('popup')
  await page.evaluate(([url, opts]) => { window.open(url, 'krateo-test-window', opts) }, [`${ORIGIN}/tall`, features] as const)
  const popup = await opened
  await popup.waitForLoadState('load')

  const win = await popup.evaluate(() => ({ inner: window.innerHeight, page: document.documentElement.scrollHeight }))
  expect(win.inner, 'the window has the height the features ask for').toBeGreaterThanOrEqual(POPUP_MAX_HEIGHT - 2)
  expect(win.page, 'the page is taller than the window').toBeGreaterThan(win.inner)

  await popup.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight) })
  const end = await popup.evaluate(() => ({ inner: window.innerHeight, lastBottom: Math.round(document.getElementById('last')!.getBoundingClientRect().bottom), y: window.scrollY }))
  expect(end.y, 'it scrolled').toBeGreaterThan(0)
  expect(end.lastBottom, 'the last element is in view at the bottom').toBeLessThanOrEqual(end.inner)
  await context.close()
})
