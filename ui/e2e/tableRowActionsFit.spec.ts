/**
 * The column of a Table's row buttons is as wide as the buttons need, no wider and never narrower: the buttons are not cut and no neighbouring
 * column loses its room to unused space. Six button sets (English and Italian, one to three buttons, with and without an icon) are measured in
 * the built app against the width their column was given. Pictures go to E2E_SHOTS when it is set (E2E_DARK=1 for the dark theme).
 */

import { expect, test, type Page } from '@playwright/test'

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

const SHOTS = process.env.E2E_SHOTS
const DARK = process.env.E2E_DARK === '1'

const str = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })

const COLUMNS = ['name', 'owner', 'cluster', 'region', 'version', 'status', 'created']

const sets: Record<string, { icon?: string; label: string }[]> = {
  'en-1-icon': [{ icon: 'fa-copy', label: 'Copy client ID' }],
  'en-2': [{ label: 'Approve' }, { label: 'Reject' }],
  'en-3-icons': [{ icon: 'fa-copy', label: 'Copy client ID' }, { icon: 'fa-check', label: 'Approve' }, { icon: 'fa-xmark', label: 'Reject' }],
  'it-1-icon': [{ icon: 'fa-copy', label: 'Copia ID client' }],
  'it-2': [{ label: 'Approva' }, { label: 'Rifiuta' }],
  'it-3-icons': [{ icon: 'fa-copy', label: 'Copia ID client' }, { icon: 'fa-check', label: 'Approva' }, { icon: 'fa-xmark', label: 'Rifiuta' }],
}

const tableOf = (name: string, set: { icon?: string; label: string }[]) => widget('Table', name, {
  actions: { navigate: set.map((_, index) => ({ id: `go-${index}`, path: '/x', type: 'navigate' })) },
  // Enough data to fill the table: a table with room to spare hands it out to every column, the buttons' too, and the buttons' own width cannot be read.
  columns: COLUMNS.map((valueKey) => ({ title: valueKey, valueKey })),
  dataSource: [COLUMNS.map((valueKey) => str(valueKey, `${valueKey} of a row with a longer text than its column`))],
  fitContent: true,
  rowActions: set.map((entry, index) => ({ actionId: `go-${index}`, icon: entry.icon, label: entry.label })),
  rowActionsDisplay: 'buttons',
})

const fixtures: Record<string, unknown> = {
  'page-actions': widget('Flex', 'page-actions', { allowedResources: ['tables'], items: Object.keys(sets).map((name) => ({ resourceRefId: name })), vertical: true }, Object.keys(sets).map((name) => ref(name, 'tables', name))),
  ...Object.fromEntries(Object.entries(sets).map(([name, set]) => [name, tableOf(name, set)])),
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
  await page.goto('/public/actions')
  await expect(page.getByRole('button', { name: /Approva/ }).first()).toBeVisible()
}

test.use({ colorScheme: DARK ? 'dark' : 'light', viewport: { height: 900, width: 1240 } })

test('each row-buttons column is as wide as its buttons, which are never cut', async ({ page }) => {
  await open(page)
  const measured = await page.locator('tbody tr.ant-table-row').evaluateAll((rows) => rows.map((row) => {
    const cell = row.lastElementChild as HTMLElement
    const buttons = [...cell.querySelectorAll<HTMLElement>('button')]
    const first = buttons[0].getBoundingClientRect()
    const last = buttons[buttons.length - 1].getBoundingClientRect()
    const box = cell.getBoundingClientRect()
    const padding = parseFloat(getComputedStyle(cell).paddingLeft)
    return {
      buttons: buttons.map((button) => `${button.textContent}:${Math.round(button.getBoundingClientRect().width)}:icon${Math.round(button.querySelector('.ant-btn-icon')?.getBoundingClientRect().width ?? 0)}:text${Math.round((button.querySelector('span:not(.ant-btn-icon)') ?? button).getBoundingClientRect().width * 10) / 10}:pad${getComputedStyle(button).paddingLeft}:gap${getComputedStyle(button).columnGap}:${getComputedStyle(button).fontSize}/${getComputedStyle(button).fontFamily.slice(0, 12)}`),
      cut: buttons.some((button) => button.scrollWidth > button.clientWidth + 1),
      label: buttons.map((button) => button.textContent).join(' / '),
      padding,
      spare: Math.round(box.width - (last.right - first.left) - 2 * padding),
      width: Math.round(box.width * 10) / 10,
      within: last.right <= box.right + 0.5 && first.left >= box.left - 0.5,
    }
  }))
  console.warn(JSON.stringify(measured))
  for (const entry of measured) {
    expect(entry.cut, `${entry.label} is cut`).toBe(false)
    expect(entry.within, `${entry.label} leaves its column`).toBe(true)
    // Room left over: a few pixels of rounding, never a whole button's chrome.
    expect(entry.spare, `${entry.label} has ${entry.spare}px of unused room`).toBeLessThanOrEqual(8)
    expect(entry.spare, `${entry.label} is ${-entry.spare}px short`).toBeGreaterThanOrEqual(-1)
  }
  if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/actions-${DARK ? 'dark' : 'light'}-1240.png` }) }
})
