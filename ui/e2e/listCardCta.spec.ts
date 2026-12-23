/**
 * A CARD'S "OPEN ... →" CUE TAKES THE CLICK OF THE WHOLE CARD (Listy, `cardCta` + `navigateTo`). The cue is a hint, not a
 * control: the card's title is the one link and its ::after covers the card (the stretched-link pattern), so a click anywhere
 * on the card, on the cue's text and on its arrow included, goes where the title goes, and the keyboard meets one link.
 * A card with a menu (the kebab) keeps the menu's own click: it opens the menu and goes nowhere. Measured in the real built
 * app, by a mouse click on the text itself, on the arrow, by keyboard, and on a card that also holds a button.
 * The widget data is mocked with `page.route`; nothing leaves the machine.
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

const card = (rowActions: unknown[] = []) => ({
  actions: { navigate: [{ id: 'docs', path: '/public/docs', type: 'navigate' }] },
  dataSource: [{ id: 'one', name: 'Incident one' }, { id: 'two', name: 'Incident two' }],
  itemTemplate: {
    cardCta: 'Open incident',
    description: 'What happened',
    navigateTo: '/public/target/{id}',
    primaryText: '{name}',
    rowActions,
    rowVariant: 'card',
  },
})
const fixtures: Record<string, unknown> = {
  'cards-plain': widget('Listy', 'cards-plain', card()),
  'cards-menu': widget('Listy', 'cards-menu', { ...card([{ actionId: 'docs', label: 'Docs' }]), itemTemplate: { ...card().itemTemplate, rowActions: [{ actionId: 'docs', label: 'Docs' }], rowActionsDisplay: 'menu' } }),
  'cards-buttons': widget('Listy', 'cards-buttons', { ...card([{ actionId: 'docs', label: 'Docs' }]), itemTemplate: { ...card().itemTemplate, rowActions: [{ actionId: 'docs', label: 'Docs' }] } }),
  'page-plain': widget('Flex', 'page-plain', { allowedResources: ['listies'], items: [{ resourceRefId: 'cards-plain' }], vertical: true }, [ref('cards-plain', 'listies', 'cards-plain')]),
  'page-menu': widget('Flex', 'page-menu', { allowedResources: ['listies'], items: [{ resourceRefId: 'cards-menu' }], vertical: true }, [ref('cards-menu', 'listies', 'cards-menu')]),
  'page-buttons': widget('Flex', 'page-buttons', { allowedResources: ['listies'], items: [{ resourceRefId: 'cards-buttons' }], vertical: true }, [ref('cards-buttons', 'listies', 'cards-buttons')]),
}

const open = async (page: Page, route: string) => {
  const snowplow = `http://localhost:${PORT}/sp`
  await page.route('**/config/config.json', (target) => target.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (target) => {
    const body = fixtures[new URL(target.request().url()).searchParams.get('name') ?? '']
    return target.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto(route)
  await expect(page.getByText('Incident one')).toBeVisible()
}

test.describe('a card with a cue', () => {
  test('a click on the cue\'s text goes where the title goes', async ({ page }) => {
    await open(page, '/public/plain')
    await page.getByText('Open incident').first().click()
    await expect(page).toHaveURL(/\/public\/target\/one$/)
  })

  test('a click on the cue\'s arrow does too', async ({ page }) => {
    await open(page, '/public/plain')
    await page.getByText('→').first().click()
    await expect(page).toHaveURL(/\/public\/target\/one$/)
  })

  test('the second card goes to its own address', async ({ page }) => {
    await open(page, '/public/plain')
    await page.getByText('Open incident').nth(1).click()
    await expect(page).toHaveURL(/\/public\/target\/two$/)
  })

  test('the keyboard meets one link per card, and Enter on it goes', async ({ page }) => {
    await open(page, '/public/plain')
    const links = page.locator('.ant-list-item a')
    await expect(links).toHaveCount(2)
    await links.first().focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/public\/target\/one$/)
  })

  test('with a footer button: the cue still goes, and the button does its own', async ({ page }) => {
    await open(page, '/public/buttons')
    await page.getByText('Open incident').first().click()
    await expect(page).toHaveURL(/\/public\/target\/one$/)
    await page.goBack()
    await expect(page.getByText('Incident one')).toBeVisible()
    await page.getByRole('button', { name: 'Docs' }).first().click()
    await expect(page).toHaveURL(/\/public\/docs$/)
  })

  test('with a menu: the cue still goes, and the menu opens without going anywhere', async ({ page }) => {
    await open(page, '/public/menu')
    await page.getByText('Open incident').first().click()
    await expect(page).toHaveURL(/\/public\/target\/one$/)
    await page.goBack()
    await expect(page.getByText('Incident one')).toBeVisible()
    const here = page.url()
    await page.locator('.ant-list-item').first().getByRole('button').first().click()
    await expect(page.getByRole('menuitem', { name: 'Docs' })).toBeVisible()
    expect(page.url()).toBe(here)
  })
})
