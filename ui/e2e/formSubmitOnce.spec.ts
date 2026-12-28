/**
 * A SLOW WRITE, PRESSED TWICE, IS WRITTEN ONCE, AND THE QUESTION ABOUT LEAVING OPENS ON THE ANSWER THAT LOSES NOTHING.
 *
 * The form stays on screen while its write is on the way, so nothing but its own busy button and held fields stands between a second
 * press and a second write. Signed in; every backend is mocked with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const api = 'widgets.templates.krateo.io/v1beta1'
const INIT = `/call?resource=layouts&apiVersion=${api}&name=app-shell&namespace=krateo-system`
const WRITE = '/call?apiVersion=composition.krateo.io%2Fv1&resource=things&name=a&namespace=krateo-system'
const SLOW = 2000

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: api,
  kind,
  metadata: { name, namespace: 'krateo-system', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})

const open = async (page: Page, cancelTo?: string) => {
  const snowplow = 'http://localhost:4174/sp'
  const writes: string[] = []
  const fixtures: Record<string, unknown> = {
    add: widget('Form', 'add', {
      actions: { rest: [{ headers: [], id: 'create', loading: { display: true }, resourceRefId: 'things', type: 'rest' }] },
      ...(cancelTo ? { buttonConfig: { secondary: { label: 'Cancel', navigateTo: cancelTo } } } : {}),
      initialValues: { title: 'Alpha' },
      stringSchema: JSON.stringify({ properties: { title: { title: 'Title', type: 'string' } }, type: 'object' }),
      submitActionId: 'create',
    }, [{ allowed: true, id: 'things', path: WRITE, payload: { apiVersion: 'composition.krateo.io/v1', kind: 'Thing', metadata: { name: 'a', namespace: 'krateo-system' } }, verb: 'POST' }]),
    'app-shell': widget('Layout', 'app-shell', { content: 'main', hasSider: false }, [
      { allowed: true, id: 'main', path: `/call?resource=forms&apiVersion=${api}&name=add&namespace=krateo-system`, payload: {}, verb: 'GET' },
    ]),
  }
  await page.addInitScript(() => {
    window.localStorage.setItem('K_user', JSON.stringify({ accessToken: 'SYNTHETIC-TOKEN-never-leaves', user: { displayName: 'Ada', username: 'ada' } }))
  })
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() === 'POST' && url.searchParams.get('resource') === 'things') {
      writes.push(request.postData() ?? '')
      await new Promise((resolve) => { setTimeout(resolve, SLOW) })
      return route.fulfill({ body: request.postData() ?? '{}', contentType: 'application/json', status: 201 })
    }
    const body = fixtures[url.searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/')
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Alpha')
  return writes
}

const submit = (page: Page) => page.locator('button[type="submit"]')

/** Presses that do not wait for the page to say it is ready: the person who presses again does not wait either. */
const pressAgain = async (page: Page) => {
  await submit(page).click({ force: true })
  await page.getByRole('textbox', { name: 'Title' }).press('Enter', { timeout: 500 }).catch(() => undefined)
  await page.keyboard.press('Enter')
}

/** Every write is confirmed first, whatever the action declares. */
const dialogButtons = (page: Page) => page.locator('.ant-modal-confirm-btns button')

const writtenOnce = async (page: Page, writes: string[]) => {
  await expect.poll(() => writes.length).toBe(1)
  await expect(submit(page)).toHaveClass(/ant-btn-loading/)
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeDisabled()
  await pressAgain(page)
  await page.waitForTimeout(SLOW + 1000)
  expect(writes).toHaveLength(1)
}

test('a double click on the submit button and on the confirmation writes once', async ({ page }) => {
  const writes = await open(page)
  await submit(page).dblclick()
  await expect(page.locator('.ant-modal-confirm')).toHaveCount(1)
  await dialogButtons(page).last().dblclick()
  await writtenOnce(page, writes)
})

test('Enter in a field, then Enter twice on the confirmation, writes once', async ({ page }) => {
  const writes = await open(page)
  await page.getByRole('textbox', { name: 'Title' }).press('Enter')
  await expect(dialogButtons(page).last()).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await writtenOnce(page, writes)
})

for (const how of ['mouse', 'keyboard'] as const) {
  test(`Reset on a changed form, by ${how}: the question opens on "Keep editing", and Enter keeps what was typed`, async ({ page }) => {
    await open(page)
    const title = page.getByRole('textbox', { name: 'Title' })
    await title.fill('Bravo')
    const reset = page.getByRole('button', { name: 'Reset' })
    if (how === 'mouse') {
      await reset.click()
    } else {
      await reset.focus()
      await page.keyboard.press('Enter')
    }
    await expect(page.getByRole('button', { name: 'Keep editing' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(title).toHaveValue('Bravo')
  })

  test(`a change of namespace under a changed form, by ${how}: asked, focus on "Keep editing"`, async ({ page }) => {
    await open(page, '/?ns=other')
    const title = page.getByRole('textbox', { name: 'Title' })
    await title.fill('Bravo')
    const cancel = page.getByRole('button', { name: 'Cancel' })
    if (how === 'mouse') {
      await cancel.click()
    } else {
      await cancel.focus()
      await page.keyboard.press('Enter')
    }
    await expect(page.getByRole('button', { name: 'Keep editing' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).not.toHaveURL(/ns=other/)
    await expect(title).toHaveValue('Bravo')
  })
}
