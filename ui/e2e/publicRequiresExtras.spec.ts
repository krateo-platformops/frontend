/**
 * A public page whose Form needs the link's fragment (`submitPost.requiresExtras`), opened without it.
 *
 * The confirmation page's form posts the link's `s` and `t` (read from the URL fragment) with the
 * username. Opened with neither, or with one, it shows the "expired link" Result from the first
 * render and sends nothing; opened with both, it shows the form. snowplow, the config and the
 * intake are mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const INTAKE = '/request-access/api/v1/'

const form = {
  buttonConfig: { primary: { block: true, label: 'Confirm and send request' }, secondary: { hidden: true } },
  stringSchema: JSON.stringify({ properties: { username: { title: 'Username', type: 'string' } }, required: ['username'], type: 'object' }),
  submitPost: {
    bodyExtras: { submission: 's', token: 't' },
    path: `${INTAKE}confirmations`,
    requiresExtras: {
      keys: ['s', 't'],
      result: { extra: [{ href: '/public/request-access', kind: 'button', label: 'Request access again' }], status: 'warning', title: 'This link has expired or was already used.' },
    },
  },
  title: 'Confirm your email',
}

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = [], annotations: Record<string, string> = {}) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { annotations, name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const fixtures: Record<string, unknown> = {
  confirm: widget('Form', 'confirm', form),
  'page-confirm': widget('Flex', 'page-confirm', { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }] }, [{
    allowed: true,
    id: 'form',
    path: '/call?resource=forms&apiVersion=widgets.templates.krateo.io/v1beta1&name=confirm&namespace=krateo-public',
    payload: {},
    verb: 'GET',
  }], { 'krateo.io/fragment-keys': 's,t' }),
}

const open = async (page: Page, address: string) => {
  const posted: string[] = []
  const snowplow = 'http://localhost:4174/sp'
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, PUBLIC_POST_PATHS: INTAKE, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.route(`**${INTAKE}**`, (route) => {
    posted.push(route.request().url())
    return route.fulfill({ body: JSON.stringify({ status: 'expired' }), contentType: 'application/json', status: 200 })
  })
  await page.goto(address)
  return posted
}

test.describe('a Form that requires the link fragment', () => {
  for (const [label, address] of [['no fragment', '/public/confirm'], ['only s', '/public/confirm#s=sub1']] as const) {
    test(`${label}: the expired-link Result, no form, nothing sent`, async ({ page }) => {
      const posted = await open(page, address)
      await expect(page.getByText('This link has expired or was already used.')).toBeVisible()
      await expect(page.getByRole('link', { name: 'Request access again' })).toHaveAttribute('href', '/public/request-access')
      await expect(page.getByRole('textbox')).toHaveCount(0)
      await page.waitForTimeout(1000)
      expect(posted).toEqual([])
    })
  }

  test('both keys: the form', async ({ page }) => {
    const posted = await open(page, '/public/confirm#s=sub1&t=tok1')
    await expect(page.getByRole('textbox')).toBeVisible()
    await expect(page.getByText('This link has expired or was already used.')).toHaveCount(0)
    expect(posted).toEqual([])
  })
})
