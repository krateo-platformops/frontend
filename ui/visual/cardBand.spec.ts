/**
 * THE SPACE UNDER THE LAST ENTRY OF A CARD THAT HOLDS A LIST OR A TABLE, MEASURED. Cards on the alerts, incidents and dashboard pages
 * had 33 to 38px of empty band under the last entry, at 1240 and at 390, where the card's own padding is 16.
 *
 * The fixture (main.tsx `?fixture=card-band&width=<n>`) is a Card with one child widget served by this spec's mock: a List as rows, a List
 * as cards, a Table. The distance from the last entry's bottom edge to the card's bottom edge must be the card's padding.
 */
import { expect, test, type Page } from '@playwright/test'

type Kind = 'rows' | 'cards' | 'table' | 'paged-rows' | 'paged-cards' | 'paragraph'

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const names = ['alpha', 'beta', 'gamma']
const widgetOf = (kind: Kind) => {
  // A body Paragraph (no type, no level): antd's one-sided margin-bottom used to sit under its last line.
  if (kind === 'paragraph') { return { name: 'Paragraph', widgetData: { allowedResources: [], text: 'gamma: the last line of the card' } } }
  if (kind === 'table') {
    return { name: 'Table', widgetData: { allowedResources: [], columns: [{ title: 'Name', valueKey: 'name' }], dataSource: names.map((name) => [cell('name', name)]) } }
  }
  const items = names.map((name) => ({ name, note: `${name} note` }))
  // A paged list that has only one page: the pager is not drawn, and nothing of it may be left under the last entry.
  const pagination = kind.startsWith('paged') ? { pageSize: 24 } : undefined
  return kind.endsWith('cards')
    ? { name: 'Listy', widgetData: { allowedResources: [], grid: { column: 3, gutter: 16, xs: 1 }, itemTemplate: { description: '{note}', primaryText: '{name}', rowVariant: 'card' }, items, pagination } }
    : { name: 'Listy', widgetData: { allowedResources: [], itemTemplate: { primaryText: '{name}', secondaryText: '{note}' }, items, pagination } }
}

const open = async (page: Page, kind: Kind, width: number) => {
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const { name, widgetData } = widgetOf(kind)
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: name, metadata: { name: 'child', namespace: 'krateo-system', uid: 'child' }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.setViewportSize({ height: 800, width: 1440 })
  await page.goto(`/visual/index.html?fixture=card-band&width=${width}&mode=light`)
  await page.getByText('gamma').first()
    .waitFor()
  await page.evaluate(() => document.fonts.ready)
}

const under = (page: Page) => page.getByTestId('card').evaluate((card) => {
  const body = card.querySelector('.ant-card-body')!
  const frame = card.querySelector('.ant-card')!.getBoundingClientRect()
  const last = [...card.querySelectorAll('tbody tr, .ant-list-item, .ant-typography')].filter((element) => element.textContent?.includes('gamma')).pop()!
  const style = getComputedStyle(body)
  return { padding: parseFloat(style.paddingBottom), space: frame.bottom - last.getBoundingClientRect().bottom - parseFloat(getComputedStyle(card.querySelector('.ant-card')!).borderBottomWidth) }
})

for (const width of [1240, 390]) {
  for (const kind of ['rows', 'cards', 'table', 'paged-rows', 'paged-cards', 'paragraph'] as const) {
    test(`${width}px: under the last entry of a ${kind} card there is the card's padding, no more`, async ({ page }) => {
      await open(page, kind, width)
      const got = await under(page)
      expect(got.space, `space under the last entry (card padding ${got.padding})`).toBeLessThanOrEqual(got.padding + 2)
    })
  }
}
