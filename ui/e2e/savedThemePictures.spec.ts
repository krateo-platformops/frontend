/**
 * PICTURES OF A SAVED PLATFORM THEME: a dashboard, a list and a form, with and without the theme, at 1240 and 390 px, light and dark
 * (`E2E_DARK=1`). Only with `E2E_SHOTS=<dir>`: it asserts nothing, it draws what the person sees. `E2E_THEME=none` draws the portal default.
 * Signed in, everything mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'
const SHOTS = process.env.E2E_SHOTS ?? ''
// Which saved Theme is drawn (E2E_SET): the 14 values of the example brand (dark), a complete light set, only the card colour (light), or none (the default).
const SET = process.env.E2E_SET ?? (process.env.E2E_THEME === 'none' ? 'none' : 'dark14')
const SAVED_THEME = SET !== 'none'
const FONT = '"Helvetica Neue", Arial, "Noto Sans", system-ui, sans-serif'
const SETS: Record<string, { custom?: Record<string, unknown>; dark: boolean; mode?: string; token: Record<string, unknown> }> = {
  cardonly: { dark: false, token: { colorBgContainer: '#f4efe6' } },
  dark14: {
    custom: { menu: { itemColor: '#bfd3da', itemHoverColor: '#ffffff', itemSelectedBg: '#1b5c66', itemSelectedColor: '#ffffff' }, sidebar: { bgGradientEnd: '#08181e', bgGradientStart: '#0b3a44' } },
    dark: true,
    mode: 'dark',
    token: { colorBgContainer: '#16202a', colorBgLayout: '#0f161d', colorBorder: '#34444f', colorPrimary: '#3db8a8', colorText: '#e8eef2', fontFamily: FONT, fontSize: 14 },
  },
  lightfull: {
    custom: { menu: { itemColor: '#1d2b27', itemHoverColor: '#0c5a4d', itemSelectedBg: '#b7d6cb', itemSelectedColor: '#0a3f36' }, sidebar: { bgGradientEnd: '#c9ddd5', bgGradientStart: '#dfeae5' } },
    dark: false,
    mode: 'light',
    token: { colorBgContainer: '#fbfdfc', colorBgLayout: '#e4eeea', colorBorder: '#a9c4ba', colorPrimary: '#0c7a6a', colorText: '#1d2b27', fontFamily: FONT, fontSize: 14 },
  },
}
const CHOSEN = SETS[SET]
const DARK = SAVED_THEME ? CHOSEN.dark : process.env.E2E_DARK === '1'
const SAVED = CHOSEN?.token ?? {}

test.skip(!SHOTS, 'pictures only: set E2E_SHOTS')
test.use({ colorScheme: DARK ? 'dark' : 'light' })

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({ allowed: true, id, path: `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`, payload: {}, verb: 'GET' })
const USER_LOCALE = '/call?resource=restactions&apiVersion=templates.krateo.io/v1&name=user-locale&namespace=krateo-system'

const tiles = [['Compositions', 42, 'across 7 namespaces'], ['Not Ready', 3, 'need attention'], ['Open incidents', 2, 'last 24 hours'], ['Alerts firing', 1, 'one new today']]
  .map(([label, value, caption]) => ({ caption, label, value }))
const TILE = { primaryText: '{label}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: '{caption}' }
const names = ['storefront', 'billing-api', 'search-index', 'media-cdn', 'auth-gateway', 'report-batch', 'mail-relay', 'metrics-store']
const row = (name: string, index: number) => [
  { kind: 'jsonSchemaType', stringValue: name, type: 'string', valueKey: 'name' },
  { kind: 'jsonSchemaType', stringValue: ['Ready', 'Ready', 'Not Ready', 'Ready'][index % 4], type: 'string', valueKey: 'state' },
  { kind: 'jsonSchemaType', stringValue: `ns-${(index % 3) + 1}`, type: 'string', valueKey: 'namespace' },
]
const stringSchema = JSON.stringify({
  properties: {
    datastore: { enum: ['etcd', 'postgres'], title: 'Datastore', type: 'string' },
    instanceName: { description: 'Shown in lists and in the page title', title: 'Instance name', type: 'string' },
    namespace: { title: 'Namespace', type: 'string' },
    replicas: { title: 'Replicas', type: 'integer' },
  },
  title: 'A blueprint',
  type: 'object',
})
const tableData = { columns: [{ title: 'Name', valueKey: 'name' }, { title: 'State', valueKey: 'state' }, { title: 'Namespace', valueKey: 'namespace' }], dataSource: names.map(row) }

/* eslint-disable sort-keys/sort-keys-fix -- the fixtures are listed by page, not alphabetically */
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { effects: SAVED_THEME ? ['theme'] : [], hasSider: true, sider: { resourceRefId: 'sider' } },
    [ref('sider', 'flexes', 'sider-content'), ...(SAVED_THEME ? [ref('theme', 'themes', 'theme')] : [])]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [
    { label: 'Dashboard', order: 1, path: '/dashboard', resourceRefId: 'dash' },
    { label: 'Compositions', order: 2, path: '/list', resourceRefId: 'list' },
    { label: 'New', order: 3, path: '/new', resourceRefId: 'new' },
    { label: 'Overlays', order: 4, path: '/overlays', resourceRefId: 'overlays' },
    { label: 'Tabs', order: 5, path: '/tabs', resourceRefId: 'tabs' },
    { label: 'Error', order: 6, path: '/broken', resourceRefId: 'broken' },
    { label: 'Docs', order: 7, path: '/docs', resourceRefId: 'docs' },
  ] }, [ref('overlays', 'flexes', 'page-overlays'), ref('tabs', 'flexes', 'page-tabs'), ref('broken', 'flexes', 'page-broken'), ref('docs', 'flexes', 'page-docs'), ref('dash', 'flexes', 'page-dash'), ref('list', 'flexes', 'page-list'), ref('new', 'flexes', 'page-new')]),
  theme: widget('Theme', 'theme', { ...(CHOSEN?.custom ? { custom: CHOSEN.custom } : {}), ...(CHOSEN?.mode ? { mode: CHOSEN.mode } : {}), token: SAVED }),
  tiles: widget('Listy', 'tiles', { dataSource: tiles, grid: { column: 4, gutter: 12, xs: 2 }, itemTemplate: TILE }),
  note: widget('Paragraph', 'note', { text: 'Three compositions need attention.' }),
  'note-2': widget('Paragraph', 'note-2', { text: 'Last checked a minute ago, from the platform inbox.', type: 'secondary' }),
  'card-dash': widget('Card', 'card-dash', { items: [{ resourceRefId: 'note' }, { resourceRefId: 'note-2' }], title: 'Needs you' }, [ref('note', 'paragraphs', 'note'), ref('note-2', 'paragraphs', 'note-2')]),
  'table-dash': widget('Table', 'table-dash', tableData),
  'page-dash': widget('Flex', 'page-dash', { allowedResources: ['listies', 'cards', 'tables'], items: ['tiles', 'card-dash', 'table-dash'].map((id) => ({ resourceRefId: id })), vertical: true },
    [ref('tiles', 'listies', 'tiles'), ref('card-dash', 'cards', 'card-dash'), ref('table-dash', 'tables', 'table-dash')]),
  'table-list': widget('Table', 'table-list', { ...tableData, pagination: { pageSize: 8 } }),
  'page-list': widget('Flex', 'page-list', { allowedResources: ['tables'], items: [{ resourceRefId: 'table-list' }], vertical: true }, [ref('table-list', 'tables', 'table-list')]),
  'form-new': widget('Form', 'form-new', { buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } }, layout: 'vertical', stringSchema, submitPost: { path: '/fixture', responses: [] } }),
  'card-new': widget('Card', 'card-new', { allowedResources: ['forms'], items: [{ resourceRefId: 'form-new' }], title: 'New composition' }, [ref('form-new', 'forms', 'form-new')]),
  'page-new': widget('Flex', 'page-new', { allowedResources: ['cards'], items: [{ resourceRefId: 'card-new' }], vertical: true }, [ref('card-new', 'cards', 'card-new')]),
}
const MD = ['A table and a code block, as a runbook shows them.', '', '| Namespace | Replicas | State |', '| --- | --- | --- |', '| ns-1 | 3 | Ready |', '| ns-2 | 2 | Not Ready |', '', '```yaml', 'apiVersion: v1', 'kind: ConfigMap', 'metadata:', '  name: storefront', '```', '', 'Inline `kubectl get pods` stays in the line.'].join('\n')
Object.assign(fixtures, {
  'md-doc': widget('Markdown', 'md-doc', { markdown: MD }),
  'btn-tip': widget('Button', 'btn-tip', { label: 'Hover me', tooltip: 'What this button does, in one sentence.' }),
  'page-docs': widget('Flex', 'page-docs', { allowedResources: ['markdowns', 'buttons'], items: ['btn-tip', 'md-doc'].map((id) => ({ resourceRefId: id })), vertical: true },
    [ref('btn-tip', 'buttons', 'btn-tip'), ref('md-doc', 'markdowns', 'md-doc')]),
  'in-dialog': widget('Paragraph', 'in-dialog', { text: 'Delete the composition storefront? Its resources are removed too.' }),
  'in-drawer': widget('Paragraph', 'in-drawer', { text: 'Details of the composition: namespace ns-1, 3 replicas, last change a minute ago.' }),
  'btn-dialog': widget('Button', 'btn-dialog', { actions: { openModal: [{ id: 'm', resourceRefId: 'in-dialog', title: 'Delete storefront', type: 'openModal' }] }, clickActionId: 'm', label: 'Open dialog', type: 'primary' }, [ref('in-dialog', 'paragraphs', 'in-dialog')]),
  'btn-drawer': widget('Button', 'btn-drawer', { actions: { openDrawer: [{ id: 'd', resourceRefId: 'in-drawer', size: 'default', title: 'Composition details', type: 'openDrawer' }] }, clickActionId: 'd', label: 'Open drawer' }, [ref('in-drawer', 'paragraphs', 'in-drawer')]),
  'tag-a': widget('Tag', 'tag-a', { color: 'success', label: 'Ready' }),
  'tag-b': widget('Tag', 'tag-b', { color: 'error', label: 'Not Ready' }),
  'tag-c': widget('Tag', 'tag-c', { label: 'ns-1' }),
  'alert-a': widget('Alert', 'alert-a', { description: 'Two compositions have not reconciled for ten minutes.', showIcon: true, title: 'Needs attention', type: 'warning' }),
  'alert-b': widget('Alert', 'alert-b', { description: 'The catalogue was refreshed.', showIcon: true, title: 'Up to date', type: 'info' }),
  'page-overlays': widget('Flex', 'page-overlays', { allowedResources: ['buttons', 'paragraphs'], items: ['btn-dialog', 'btn-drawer'].map((id) => ({ resourceRefId: id })) },
    [ref('btn-dialog', 'buttons', 'btn-dialog'), ref('btn-drawer', 'buttons', 'btn-drawer')]),
  'tab-one': widget('Flex', 'tab-one', { allowedResources: ['tags', 'alerts'], items: ['alert-a', 'tag-a', 'tag-b', 'tag-c', 'alert-b'].map((id) => ({ resourceRefId: id })), vertical: true },
    [ref('alert-a', 'alerts', 'alert-a'), ref('tag-a', 'tags', 'tag-a'), ref('tag-b', 'tags', 'tag-b'), ref('tag-c', 'tags', 'tag-c'), ref('alert-b', 'alerts', 'alert-b')]),
  'tab-two': widget('Paragraph', 'tab-two', { text: 'The second tab.' }),
  'tabs-w': widget('Tabs', 'tabs-w', { allowedResources: ['flexes', 'paragraphs'], items: [{ key: 'one', label: 'Status', resourceRefId: 'tab-one' }, { key: 'two', label: 'History', resourceRefId: 'tab-two' }] },
    [ref('tab-one', 'flexes', 'tab-one'), ref('tab-two', 'paragraphs', 'tab-two')]),
  'page-tabs': widget('Flex', 'page-tabs', { allowedResources: ['tabs'], items: [{ resourceRefId: 'tabs-w' }], vertical: true }, [ref('tabs-w', 'tabs', 'tabs-w')]),
  'result-bad': widget('Result', 'result-bad', { status: 'error', subTitle: 'The list could not be read. Try again in a moment.', title: 'Something went wrong' }),
  'page-broken': widget('Flex', 'page-broken', { allowedResources: ['results', 'tables'], items: ['result-bad', 'table-missing'].map((id) => ({ resourceRefId: id })), vertical: true },
    [ref('result-bad', 'results', 'result-bad'), ref('table-missing', 'tables', 'table-missing')]),
})
/* eslint-enable sort-keys/sort-keys-fix */

const open = async (page: Page, width: number, path: string) => {
  await page.setViewportSize({ height: 900, width })
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, PUBLIC_POST_PATHS: '/fixture/', SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: process.env.E2E_LANG ?? 'en', state: 'ready' } }), contentType: 'application/json' })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(path)
  await page.waitForTimeout(1500)
}

const away = (page: Page) => page.mouse.move(2, 880)
const PAGES = [
  ['dashboard', '/dashboard', '.ant-statistic, .ant-table', undefined],
  ['list', '/list', '.ant-table', undefined],
  ['form', '/new', '.ant-form', undefined],
  ['dialog', '/overlays', '.ant-btn-primary', async (page: Page) => { await page.getByRole('button', { name: 'Open dialog' }).click(); await page.locator('.ant-modal').waitFor() }],
  ['drawer', '/overlays', '.ant-btn-primary', async (page: Page) => { await page.getByRole('button', { name: 'Open drawer' }).click(); await page.locator('.ant-drawer-right').waitFor() }],
  ['menu', '/dashboard', '.ant-statistic, .ant-table', async (page: Page) => { await page.locator('button[aria-haspopup="menu"]').first().click(); await page.locator('.ant-popover').waitFor() }],
  ['tabs', '/tabs', '.ant-tabs', undefined],
  ['profile', '/profile', '.ant-card', undefined],
  ['tooltip', '/docs', '.ant-btn', async (page: Page) => { await page.getByRole('button', { name: 'Hover me' }).hover(); await page.locator('.ant-tooltip').waitFor() }],
  ['markdown', '/docs', 'table', undefined],
  ['error', '/broken', '.ant-result', undefined],
] as const

for (const width of [1240, 390]) {
  for (const [name, path, mark, step] of PAGES) {
    test(`${name} at ${width}px`, async ({ page }) => {
      await open(page, width, path)
      await expect(page.locator(mark).first()).toBeVisible()
      if (step) { await step(page) }
      await page.waitForTimeout(400)
      if (name !== 'tooltip') { await away(page) }
      await page.screenshot({ fullPage: true, path: `${SHOTS}/${name}-${SET}-${DARK ? 'dark' : 'light'}-${width}.png` })
    })
  }
}
