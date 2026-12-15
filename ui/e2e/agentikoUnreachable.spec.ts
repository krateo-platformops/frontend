/**
 * An agent entry point when Agentiko is set up but cannot be reached. Licensed (an endpoint is configured) and the
 * probe answered 503: the header toggle and every `intent: agentiko` Button are disabled, each with a reason a
 * KEYBOARD reaches (a disabled control takes no focus of its own, so the reason rides on something that does); and
 * a click does nothing. When the probe answers, they are live. jsdom cannot show focus opening a note, so this runs
 * in a browser.
 *
 * snowplow, the config and the agent endpoint are mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const REASON = 'Agentiko isn’t available right now'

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

const open = async (page: Page, probeStatus: number) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AGENTIKO_API_BASE_URL: `http://localhost:${PORT}/agent`, AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, NAV: `/call?resource=menus&apiVersion=${api}&name=sidebar-nav&namespace=krateo-system`, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/agent/**', (route) => route.fulfill({ body: '{}', contentType: 'application/json', status: probeStatus }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/new')
  await expect(page.getByRole('button', { name: 'Ask Agentiko' })).toBeVisible()
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1440, 390]) {
    test.describe(`${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { height: 900, width } })

      test('unreachable: the Button and the header toggle are disabled, and each reason shows on KEYBOARD focus', async ({ page }) => {
        await open(page, 503)
        const ask = page.getByRole('button', { name: 'Ask Agentiko' })
        if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/agentiko-unreachable-${scheme}-${width}.png` }) }
        await expect(ask).toBeDisabled()
        // the Button's reason rides on a focusable wrapper
        const stop = page.locator('span[tabindex="0"]').filter({ has: ask })
        await stop.focus()
        const reason = page.getByRole('tooltip', { name: REASON })
        await expect(reason).toBeVisible()
        await stop.evaluate((node) => { (node as HTMLElement).blur() })
        await expect(reason).toBeHidden()
        // the header toggle is aria-disabled and focusable, and its reason is text on it that its description names
        const toggle = page.locator('button[aria-pressed]').filter({ hasText: 'Agentiko' }).first()
        await expect(toggle).toHaveAttribute('aria-disabled', 'true')
        await toggle.focus()
        await expect(toggle).toBeFocused()
        await expect(toggle).toHaveAccessibleDescription(/Not reachable/)
        // a click opens the rail on the status panel, which names the cause and offers Check again
        await toggle.click({ force: true })
        await expect(page).not.toHaveURL(/ask=/)
        const panel = page.getByTestId('agentiko-unavailable')
        await expect(panel).toContainText('not reachable right now')
        await expect(panel.getByRole('button', { name: 'Check again' })).toBeVisible()
      })

      test('reachable: both are live', async ({ page }) => {
        await open(page, 200)
        await expect(page.getByRole('button', { name: 'Ask Agentiko' })).toBeEnabled()
        const toggle = page.locator('button[aria-pressed]').filter({ hasText: 'Agentiko' }).first()
        await expect(toggle).toHaveAttribute('aria-disabled', 'false')
      })
    })
  }
}
