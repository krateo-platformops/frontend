/**
 * THE ACCOUNT MENU'S LANGUAGE ROW, DISABLED, STILL SAYS WHAT IT IS AND WHY.
 *
 * Without a per-person settings store (the `user-locale` read answers `available: false`) the Language
 * item is disabled, never hidden, and its label, the language in force and the reason line are text
 * under the globe. A real browser at 1920x1080 in both themes: each of them has to be inside the
 * popover, have a size, and be a colour other than its own background. Every backend is mocked with
 * `page.route`; nothing leaves the machine.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'

const SHOTS = process.env.USERMENU_SHOTS
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const USER_LOCALE = '/call?resource=restactions&name=user-locale&namespace=krateo-system'
const REASON = 'Personal settings aren’t enabled on this platform'

const shell = {
  apiVersion: api,
  kind: 'Layout',
  metadata: { name: 'app-shell', namespace: 'krateo-system', uid: 'uid-app-shell' },
  spec: { widgetData: { hasSider: false } },
  status: { resourcesRefs: { items: [] }, widgetData: { hasSider: false } },
}

const open = async (page: Page, theme: 'dark' | 'light', available: boolean) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.setViewportSize({ height: 1080, width: 1920 })
  await page.addInitScript(([mode]) => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada Lovelace', username: 'ada' } }))
    window.localStorage.setItem('krateo-theme-mode', mode)
  }, [theme])
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name')
    const locale = available
      ? { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: 'en', personal: 'en', state: 'ready' }
      : { available: false, orgDefault: 'en', state: 'disabled' }
    const answers: Record<string, unknown> = { 'app-shell': shell, 'user-locale': { status: locale } }
    const body = name ? answers[name] : undefined
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /Account menu$/ }).click()
  const popover = page.locator('.ant-popover:not(.ant-popover-hidden)').last()
  await expect(popover.getByRole('menuitem', { name: /Language/ })).toBeVisible()
  // The popover is positioned after it mounts and then scales in, and its rows lay out with it: a read
  // in that window sees a zero-size box at the page's corner. Measure once the Language row's box is
  // non-empty and has not moved for ten consecutive frames (frames, not a timer: the test's own timeout
  // is the only clock).
  await popover.getByRole('menuitem', { name: /Language/ }).evaluate((row) => new Promise<void>((resolve) => {
    const key = () => {
      const rect = row.getBoundingClientRect()
      return `${rect.x},${rect.y},${rect.width},${rect.height}`
    }
    let last = ''
    let same = 0
    const frame = () => {
      const now = key()
      const rect = row.getBoundingClientRect()
      same = now === last && rect.width > 0 && rect.height > 0 ? same + 1 : 0
      last = now
      if (same >= 10) {
        resolve()
        return
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }))
  return popover
}

/** What the eye gets of one piece of text: where it is, how big, its colour, and the first opaque background behind it. */
const measure = (locator: Locator) => locator.evaluate((el) => {
  const rect = el.getBoundingClientRect()
  const style = getComputedStyle(el)
  let backdrop = 'rgba(0, 0, 0, 0)'
  for (let node: Element | null = el; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor
    if (color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') {
      backdrop = color
      break
    }
  }
  return {
    backdrop,
    color: style.color,
    height: rect.height,
    opacity: Number(style.opacity),
    // Does the pixel at the middle of the text belong to the text? A box clipped away by an ancestor's
    // `overflow: hidden` still has a size and a colour, but the point is no longer its own.
    painted: (() => {
      const hit = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2)
      return hit !== null && el.contains(hit)
    })(),
    rect: { bottom: rect.bottom, left: rect.left, right: rect.right, top: rect.top },
    visibility: style.visibility,
    width: rect.width,
  }
})

for (const theme of ['light', 'dark'] as const) {
  test(`the disabled language row shows its label, value and reason in the ${theme} theme`, async ({ page }) => {
    const popover = await open(page, theme, false)
    if (SHOTS) {
      await popover.screenshot({ path: `${SHOTS}/disabled-${theme}.png` })
    }
    const panel = await popover.locator('.ant-popover-container, .ant-popover-inner').first().boundingBox()
    expect(panel).not.toBeNull()
    const row = popover.getByRole('menuitem', { name: /Language/ })
    for (const [what, locator] of [
      ['label', row.getByText('Language', { exact: true })],
      ['value', row.getByText('English', { exact: true })],
      ['reason', row.getByText(REASON)],
    ] as const) {
      // eslint-disable-next-line no-await-in-loop -- three texts, one after the other
      const seen = await measure(locator)
      const at = `${what}: ${JSON.stringify(seen)}`
      expect(seen.width, at).toBeGreaterThan(0)
      expect(seen.height, at).toBeGreaterThan(0)
      expect(seen.visibility, at).toBe('visible')
      expect(seen.painted, at).toBe(true)
      expect(seen.opacity, at).toBeGreaterThan(0)
      expect(seen.color, at).not.toBe(seen.backdrop)
      expect(seen.rect.left, at).toBeGreaterThanOrEqual(panel!.x - 0.5)
      expect(seen.rect.right, at).toBeLessThanOrEqual(panel!.x + panel!.width + 0.5)
      expect(seen.rect.top, at).toBeGreaterThanOrEqual(panel!.y - 0.5)
      expect(seen.rect.bottom, at).toBeLessThanOrEqual(panel!.y + panel!.height + 0.5)
    }
  })

  test(`the enabled language row, ${theme} theme`, async ({ page }) => {
    const popover = await open(page, theme, true)
    const row = popover.getByRole('menuitem', { name: /Language/ })
    await expect(row.getByText('Language', { exact: true })).toBeVisible()
    await expect(row.getByText(REASON)).toHaveCount(0)
    const seen = await measure(row.getByText('Language', { exact: true }))
    expect(seen.painted, JSON.stringify(seen)).toBe(true)
    if (SHOTS) {
      await popover.screenshot({ path: `${SHOTS}/enabled-${theme}.png` })
    }
  })
}
