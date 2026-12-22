/**
 * A widget whose read failed 401 holds (loading, never the error card) while the in-place session-resume
 * modal is up (utils/authFailureHeldByResume).
 *
 * A real browser against a stubbed snowplow: the page's one widget answers 401 "token is expired", the
 * authn strategies list offers basic sign-in, so the "Session expired" modal opens over the page.
 * `E2E_SHOTS`, when set, is a directory that receives a screenshot of the page behind the modal.
 */
import { expect, test } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api, kind, metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items: refs }, widgetData },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [{ allowed: true, id: 'main', path: `/call?resource=paragraphs&apiVersion=${api}&name=orders&namespace=krateo-system`, payload: {}, verb: 'GET' }]),
}

test('a 401 behind the session-resume modal holds, it does not show the error card', async ({ page }) => {
  const snowplow = 'http://localhost:4174/sp'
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
  await page.route('**/sp/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/strategies')) {
      return route.fulfill({ body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), contentType: 'application/json' })
    }
    const name = url.searchParams.get('name') ?? ''
    if (name === 'orders') {
      return route.fulfill({ body: JSON.stringify({ code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }), contentType: 'application/json', status: 401 })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await expect(page.getByRole('dialog')).toBeVisible()
  // Let any error card that was going to be drawn be drawn.
  await page.waitForTimeout(1500)
  if (process.env.E2E_SHOTS) { await page.screenshot({ path: `${process.env.E2E_SHOTS}/${process.env.E2E_SHOT_NAME ?? 'behind-modal'}.png` }) }
  if (process.env.E2E_SHOTS) {
    // The resume surface is a full-viewport opaque layer: hide it (not the page) to photograph what is behind it.
    await page.addStyleTag({ content: '[role=dialog][aria-modal=true] { display: none !important }' })
    await page.screenshot({ path: `${process.env.E2E_SHOTS}/${process.env.E2E_SHOT_NAME ?? 'behind-modal'}-page.png` })
  }
  await expect(page.getByTestId('widget-error')).toHaveCount(0)
})
