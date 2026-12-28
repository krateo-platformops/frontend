/**
 * The names of the fields still missing, in the action bar's status: a field's name is read in full, wide or narrow,
 * with one name and with six (three are listed and "+3" says the rest), in Italian. Nothing is cut with an ellipsis.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine. The form is the public
 * request-access page's, whose language is the browser's.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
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

const TITLES = [
  'Nome dell’applicazione in produzione',
  'Namespace di destinazione del servizio',
  'Dimensione del volume di archiviazione',
  'Indirizzo del repository del codice sorgente',
  'Responsabile del centro di costo',
  'Finestra di manutenzione concordata',
]

const fixturesFor = (required: number): Record<string, unknown> => {
  const keys = TITLES.map((_, index) => `field${index}`)
  const stringSchema = JSON.stringify({
    // Two more sections (the optional ones) make the form framed (sections.ts isFramed), which is what shows the action bar's list of what is left.
    properties: { ...Object.fromEntries(keys.map((key, index) => [key, { title: TITLES[index], type: 'string' }])), extra: { properties: { note: { type: 'string' } }, title: 'Altro', type: 'object' }, more: { properties: { tag: { type: 'string' } }, title: 'Ancora', type: 'object' } },
    required: keys.slice(0, required),
    type: 'object',
  })
  return {
    'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards'], items: [{ resourceRefId: 'request-access-card' }], vertical: true }, [ref('request-access-card', 'cards', 'request-access-card')]),
    'request-access': widget('Form', 'request-access', {
      buttonConfig: { primary: { label: 'Crea' }, secondary: { hidden: true } },
      layout: 'vertical',
      stringSchema,
      submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'success', title: 'Fatto' }, when: { status: [202] } }] },
      title: 'Modulo',
    }),
    'request-access-card': widget('Card', 'request-access-card', { allowedResources: ['forms'], items: [{ resourceRefId: 'request-access' }], variant: 'outlined' }, [ref('request-access', 'forms', 'request-access')]),
  }
}

const open = async (page: Page, required: number) => {
  const snowplow = `http://localhost:${PORT}/sp`
  const fixtures = fixturesFor(required)
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, PUBLIC_POST_PATHS: '/request-access/api/v1/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/request-access')
  await expect(page.locator('[data-form-attention]')).toBeVisible()
}

test.use({ locale: 'it-IT' })

for (const width of [1240, 600, 400, 320]) {
  for (const required of [1, 6]) {
    test(`${required} missing name(s) at ${width}px are read in full`, async ({ page }) => {
      await page.setViewportSize({ height: 900, width })
      await open(page, required)
      const status = page.locator('[data-form-attention]')
      await expect(status).toContainText(TITLES[0])
      const names = status.locator('[class*="attentionNames"]')
      const shown = Math.min(required, 3)
      // eslint-disable-next-line no-await-in-loop -- a handful of reads in order
      for (const title of TITLES.slice(0, shown)) { await expect(names).toContainText(title) }
      if (required > 3) { await expect(names).toContainText(`+${required - 3}`) }
      // Nothing is cut: the text fits its box, no ellipsis is set, and the box stays inside the screen.
      if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/names-${required}-${width}.png` }) }
      const cut = await names.evaluate((element) => ({ ellipsis: getComputedStyle(element).textOverflow === 'ellipsis', hidden: element.scrollWidth > element.clientWidth + 1 }))
      expect(cut).toEqual({ ellipsis: false, hidden: false })
      const box = await names.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1)
      const scrolled = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(scrolled).toBeLessThanOrEqual(width + 1)
    })
  }
}
