/**
 * Two tabs of one browser. Tab 2 belongs to Ada and "sleeps" (the browser has not delivered its storage events yet). In tab 1 Grace signs
 * in and has a conversation, which the portal saves. Then tab 2 wakes: it empties what it holds for Ada, and that must not delete the
 * conversation Grace saved.
 *
 * "Sleeping" is made by holding the `storage` events of tab 2 and releasing them after Grace's thread is saved. Every backend is mocked
 * with `page.route`; nothing leaves the machine.
 */
import { expect, test, type Page } from '@playwright/test'

const PORTAL = 'http://localhost:4174'
const CURRENT_KEY = 'krateo.agentiko.current.v1'
const ADA = { accessToken: 'ada-token', groups: [], user: { avatarURL: '', displayName: 'Ada Lovelace', username: 'ada' } }
const GRACE = { accessToken: 'grace-token', groups: [], user: { avatarURL: '', displayName: 'Grace Hopper', username: 'grace' } }
const GRACES_THREAD = { messages: [{ createdAt: 5, id: 'g1', role: 'user', text: 'a question of grace' }], sessionId: 'grace-live', updatedAt: 5 }

const mockBackend = async (page: Page) => {
  await page.route('**/sp/**', (route) => route.fulfill({ body: JSON.stringify({ message: 'not found' }), contentType: 'application/json', status: 404 }))
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${PORTAL}/sp/authn`, EVENTS_API_BASE_URL: `${PORTAL}/sp/events`, EVENTS_PUSH_API_BASE_URL: `${PORTAL}/sp/events`, INIT: '/call?resource=layouts&name=app-shell&namespace=krateo-system', SNOWPLOW_API_BASE_URL: `${PORTAL}/sp` },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/authn/strategies', (route) => route.fulfill({ body: JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), contentType: 'application/json' }))
  await page.route('**/sp/authn/basic/login', (route) => route.fulfill({ body: JSON.stringify(GRACE), contentType: 'application/json' }))
}

test('a waking tab of Ada does not delete the conversation Grace saved', async ({ context }) => {
  const sleeping = await context.newPage()
  await mockBackend(sleeping)
  // Tab 2 starts as Ada's (her session is seeded once) and holds its storage events until it is told to wake.
  await sleeping.addInitScript((ada) => {
    if (window.localStorage.getItem('K_user') === null) { window.localStorage.setItem('K_user', JSON.stringify(ada)) }
    const held: (() => void)[] = []
    const add = window.addEventListener.bind(window)
    window.addEventListener = ((type: string, listener: EventListener, options?: boolean | AddEventListenerOptions) => {
      if (type === 'storage') {
        add(type, (event) => {
          held.push(() => {
            listener(event)
          })
        }, options)

        return
      }
      add(type, listener, options)
    }) as typeof window.addEventListener
    const wake = () => {
      held.splice(0).forEach((run) => {
        run()
      })
    }
    Object.assign(window, { wake })
  }, ADA)
  await sleeping.goto('/login')
  await expect(sleeping.getByLabel('Username')).toBeVisible()

  const active = await context.newPage()
  await mockBackend(active)
  await active.goto('/login')
  await active.getByLabel('Username').fill('grace')
  await active.getByLabel('Password').fill('pw')
  await active.getByRole('button', { name: /sign in/i }).click()
  await active.waitForFunction(() => (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username === 'grace')
  // Grace's conversation, as the portal saves it.
  await active.evaluate(([key, thread]) => { localStorage.setItem(key, JSON.stringify(thread)) }, [CURRENT_KEY, GRACES_THREAD] as const)

  // Tab 2 wakes (the held events run): it empties its store for Ada, and Grace's thread must stay.
  await sleeping.evaluate(() => { (window as unknown as { wake: () => void }).wake() })
  await sleeping.waitForTimeout(500)
  expect(await active.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as unknown, CURRENT_KEY)).toEqual(GRACES_THREAD)
})
