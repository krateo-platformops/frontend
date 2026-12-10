/**
 * A Listy `dataSource` item that a RESTAction emitted may carry `labelKey` beside its literal `label`.
 * In a real browser the catalog text wins in Italian, the literal-or-English text stays in English, an
 * item without a key keeps its literal, and `primaryText: '{label}'` substitutes the resolved text.
 * The widget data is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

import itCatalog from '../src/i18n/it.json' with { type: 'json' }

const PORT = Number(process.env.E2E_PORT ?? 4174)
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const fixtures: Record<string, unknown> = {
  'keyed-list': widget('Listy', 'keyed-list', {
    // `dataSource` items are open objects a RESTAction computed: the key sits beside the literal.
    dataSource: [
      { label: 'Dismiss everything', labelKey: 'app.common.action.cancel' },
      { label: 'Try once more', labelKey: 'app.common.action.retry' },
      { label: 'Only a literal' },
    ],
    itemTemplate: { primaryText: '{label}' },
  }),
  'page-list': widget('Flex', 'page-list', { allowedResources: ['listies'], items: [{ resourceRefId: 'keyed-list' }], vertical: true }, [ref('keyed-list', 'listies', 'keyed-list')]),
}

const open = async (page: Page) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/list')
  await expect(page.getByText('Only a literal')).toBeVisible()
}

test.describe('an Italian browser', () => {
  test.use({ locale: 'it-IT' })

  test('reads the catalog text for an item with a key, and the literal for one without', async ({ page }) => {
    await open(page)
    await expect(page.getByText(itCatalog['app.common.action.cancel'], { exact: true })).toBeVisible()
    await expect(page.getByText(itCatalog['app.common.action.retry'], { exact: true })).toBeVisible()
    await expect(page.getByText('Dismiss everything')).toHaveCount(0)
    await expect(page.getByText('Try once more')).toHaveCount(0)
  })
})

test.describe('an English browser', () => {
  test.use({ locale: 'en-US' })

  test('reads the English catalog text for an item with a key', async ({ page }) => {
    await open(page)
    await expect(page.getByText('Cancel', { exact: true })).toBeVisible()
    await expect(page.getByText('Retry', { exact: true })).toBeVisible()
    await expect(page.getByText('Dismiss everything')).toHaveCount(0)
  })
})
