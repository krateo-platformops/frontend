/**
 * Option cards (a closed choice whose options all carry a description) with a field help under them: the help is at least as far under the cards as the
 * cards are from each other, so it does not look glued to them; under a plain input it stays where it was. Read in a real browser at 390 and 1240 px. Signed in, everything mocked with
 * `page.route`; nothing leaves the machine. `E2E_SHOTS=<dir>` saves a picture, `E2E_UI_LANG=it` draws it in Italian.
 */
import { appendFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

const PORT = process.env.E2E_PORT ?? '4174'
const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'
const api = 'widgets.templates.krateo.io/v1beta1'
const SHOTS = process.env.E2E_SHOTS ?? ''
const LANG = process.env.E2E_UI_LANG ?? 'en'
const DARK = process.env.E2E_DARK === '1'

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

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const stringSchema = JSON.stringify({
  title: 'share',
  type: 'object',
  required: ['name', 'scope'],
  properties: {
    name: { type: 'string', title: 'Name' },
    scope: {
      type: 'string',
      title: 'What they can do',
      oneOf: [
        { const: 'read', title: 'Can open', description: 'Sees it and reads it.' },
        { const: 'write', title: 'Can open and change', description: 'Opens, changes the values, pauses.' },
        { const: 'all', title: 'Can open, change and delete', description: 'Opens, changes and deletes.' },
      ],
    },
  },
})
const fixtures: Record<string, unknown> = {
  'app-shell': widget('Layout', 'app-shell', { hasSider: true, sider: { resourceRefId: 'sider' } }, [ref('sider', 'flexes', 'sider-content')]),
  'sider-content': widget('Flex', 'sider-content', { allowedResources: ['menus'], items: [{ resourceRefId: 'nav' }], vertical: true }, [ref('nav', 'menus', 'sidebar-nav')]),
  share: widget('Form', 'share', {
    buttonConfig: { primary: { label: 'Share' }, secondary: { hidden: true } },
    fieldHelp: [{ name: 'name', text: 'The username of the person, exactly as it is.' }, { name: 'scope', text: 'These rights cover only the composition. Whoever has no access to its blueprint does not see all the values.' }],
    layout: 'vertical',
    stringSchema,
    submitPost: { path: '/share/api/v1/shares', responses: [{ result: { status: 'success', title: 'Shared' }, when: { status: [202] } }] },
    title: 'Share orders-db',
  }),
  page: widget('Flex', 'page', { allowedResources: ['forms'], items: [{ resourceRefId: 'share' }], vertical: true }, [ref('share', 'forms', 'share')]),
  'sidebar-nav': widget('Menu', 'sidebar-nav', { items: [{ label: 'page', order: 1, path: '/page', resourceRefId: 'page' }] }, [ref('page', 'flexes', 'page')]),
}
/* eslint-enable sort-keys/sort-keys-fix */

const open = async (page: Page, width: number, path: string) => {
  await page.setViewportSize({ height: 900, width })
  const snowplow = `http://localhost:${PORT}/sp`
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow, USER_LOCALE },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/call**', (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'user-locale') {
      return route.fulfill({ body: JSON.stringify({ status: { available: true, cmName: 'ada-settings', namespace: 'krateo-system', orgDefault: '', personal: LANG, state: 'ready' } }), contentType: 'application/json' })
    }
    const body = fixtures[name]
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(path)
}

for (const width of [1240, 390]) {
  test(`the help under option cards is at least as far from them as they are from each other at ${width}px`, async ({ page }) => {
    await open(page, width, '/page')
    await expect(page.getByText('These rights cover only the composition')).toBeVisible()
    await page.waitForTimeout(800)
    if (SHOTS) { await page.screenshot({ fullPage: true, path: `${SHOTS}/option-cards-help-${LANG}${DARK ? '-dark' : ''}-${width}.png` }) }
    // The distance from a field's control to its help, both inside the field's own item.
    const under = async (help: string) => page.evaluate((start) => {
      const note = Array.from(document.querySelectorAll('*')).find((el) => el.children.length === 0 && el.textContent?.startsWith(start))!
      const item = note.closest('.ant-form-item')!
      return note.getBoundingClientRect().top - item.querySelector('.ant-form-item-control-input')!.getBoundingClientRect().bottom
    }, help)
    const input = await under('The username of the person')
    const cards = await under('These rights cover only')
    const between = await page.locator('[class*="choiceCardList"]').evaluate((list) => Number.parseFloat(getComputedStyle(list).rowGap))
    if (SHOTS) { appendFileSync(`${SHOTS}/option-cards-numbers.txt`, `${width}px under input=${input} under cards=${cards} cards apart=${between}\n`) }
    expect(cards, `the help sits ${cards}px under the cards, which sit ${between}px apart`).toBeGreaterThanOrEqual(between - 0.5)
    expect(input, 'the help under a plain input is unchanged').toBe(2)
  })
}
