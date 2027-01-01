/**
 * Parts that may be out of date move nothing: the page says it in one line above its content, and what is under it only goes down by that
 * line, the header's row of buttons included. On a phone the line's text has the whole width, with its button under it.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = Number(process.env.E2E_PORT ?? 4174)
const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const snowplow = `http://localhost:${PORT}/sp`

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${id}&namespace=krateo-public`, payload: {}, verb: 'GET' })
const button = (name: string, label: string) => widget('Button', name, { actions: { navigate: [{ id: 'go', path: '/public/other', type: 'navigate' }] }, clickActionId: 'go', label, type: 'default' })
const fixtures: Record<string, unknown> = {
  facts: widget('Paragraph', 'facts', { text: '10 resources managed' }),
  'page-stale': widget('Flex', 'page-stale', { allowedResources: ['pageheaders', 'cards', 'paragraphs'], items: [{ resourceRefId: 'top' }, { resourceRefId: 'panel' }, { resourceRefId: 'rest' }], vertical: true }, [ref('top', 'pageheaders'), ref('panel', 'cards'), ref('rest', 'paragraphs')]),
  panel: widget('Card', 'panel', { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'facts' }], title: 'Resources' }, [ref('facts', 'paragraphs')]),
  refresh: button('refresh', 'Sync now'),
  rest: widget('Paragraph', 'rest', { text: 'The rest is fine' }),
  share: button('share', 'Share'),
  top: widget('PageHeader', 'top', { allowedResources: ['buttons'], items: [{ resourceRefId: 'refresh' }, { resourceRefId: 'share' }], title: 'orders-db' }, [ref('refresh', 'buttons'), ref('share', 'buttons')]),
}

const headersOf = (name: string, old: boolean) => ({ 'x-snowplow-refresh-digest': `v1.${name}${old ? '.old' : ''}`, 'x-snowplow-refresh-key': name })

const open = async (page: Page, old: string[]) => {
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', async (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const body = fixtures[name]
    await route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', headers: headersOf(name, old.includes(name)), status: body ? 200 : 404 })
  })
  await page.goto('/public/stale')
  await expect(page.getByText('The rest is fine')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** The boxes that must keep their size and their place beside each other. */
const boxes = async (page: Page) => {
  const drawn = [page.getByRole('heading', { name: 'orders-db' }), page.getByRole('button', { name: 'Sync now' }), page.getByRole('button', { name: 'Share' }), page.locator('.ant-card'), page.getByText('10 resources managed'), page.getByText('The rest is fine')]
  return Promise.all(drawn.map(async (one) => {
    const box = await one.first().boundingBox()
    if (!box) { throw new Error('a part is not drawn') }
    return box
  }))
}

for (const width of [1240, 390]) {
  test(`stale buttons, card and texts stay where they were beside each other, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ height: 900, width })
    await open(page, [])
    await expect(page.getByRole('status')).toHaveCount(0)
    const before = await boxes(page)
    await open(page, Object.keys(fixtures))
    await expect(page.getByRole('status')).toHaveCount(1)
    const after = await boxes(page)

    const down = after[0].y - before[0].y
    expect(down).toBeGreaterThan(0)
    after.forEach((box, index) => {
      expect(box.x).toBeCloseTo(before[index].x, 0)
      expect(box.y - before[index].y).toBeCloseTo(down, 0)
      expect(box.width).toBeCloseTo(before[index].width, 0)
      expect(box.height).toBeCloseTo(before[index].height, 0)
    })

    // One dot for the header, one for the card, one for the text outside both.
    await expect(page.getByTitle(/^May be out of date: /)).toHaveCount(3)
    await expect(page.getByTitle('May be out of date: the title and its status, “Sync now”, “Share”')).toHaveCount(1)
  })
}

test('on a phone the line’s button stands under its text', async ({ page }) => {
  await page.setViewportSize({ height: 900, width: 390 })
  await open(page, ['facts'])
  const line = page.getByRole('status')
  await expect(line).toHaveCount(1)
  const text = await line.locator('.ant-alert-section').boundingBox()
  const again = await line.getByRole('button').boundingBox()
  const box = await line.boundingBox()
  if (!text || !again || !box) { throw new Error('the line is not drawn') }
  expect(again.y).toBeGreaterThanOrEqual(text.y + text.height - 1)
  expect(text.width).toBeGreaterThan(box.width * 0.8)
})

for (const [locale, language, again] of [['en-US', 'Language', 'Try again'], ['it-IT', 'Lingua', 'Riprova']] as const) {
  test.describe(`a page without the portal's frame, ${locale}`, () => {
    test.use({ locale })
    for (const width of [1240, 390, 320]) {
      test(`the language choice in the corner covers nothing of the line, at ${width}`, async ({ page }) => {
        await page.setViewportSize({ height: 900, width })
        await open(page, ['facts'])
        const line = page.getByRole('status')
        await expect(line.getByRole('button', { name: again })).toBeVisible()
        const choice = await page.locator('.ant-select').filter({ has: page.getByRole('combobox', { name: language }) }).boundingBox()
        const box = await line.boundingBox()
        if (!choice || !box) { throw new Error('the line or the language choice is not drawn') }
        expect(box.y).toBeGreaterThanOrEqual(choice.y + choice.height)
        // Below it, not far below it.
        expect(box.y - choice.y - choice.height).toBeLessThanOrEqual(16)
      })
    }
  })
}
