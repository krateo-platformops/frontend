import { expect, type Page, test } from '@playwright/test'

/**
 * Two tabs of one browser (one context, so one `localStorage`). A person has a conversation in the second tab; the first tab signs
 * somebody else in. The second tab must not show the conversation, and must not write it to storage for the other person. The same
 * person signing in again, in either tab, costs nobody the conversation.
 */
const URL = '/visual/index.html?fixture=sign-in-tabs&mode=light'
const CONVERSATION = 'a question that only ada asked'

const open = async (page: Page) => {
  await page.goto(URL)
  await expect(page.getByTestId('who')).toBeAttached()
}

/** Ada signs in and asks something in `first`; `second` is opened on it. Both then show it. */
const adaInTwoTabs = async (first: Page, second: Page) => {
  await open(first)
  await first.getByRole('button', { name: 'Sign in as ada' }).click()
  await first.getByRole('button', { name: 'Ask as the one signed in' }).click()
  await expect(first.getByTestId('conversation')).toContainText(CONVERSATION)
  await expect.poll(() => first.evaluate(() => Object.keys(localStorage).some((key) => (localStorage.getItem(key) ?? '').includes('only ada asked')))).toBe(true)
  await first.reload()
  await open(second)
  await expect(first.getByTestId('conversation')).toContainText(CONVERSATION)
  await expect(second.getByTestId('conversation')).toContainText(CONVERSATION)
}

const storedText = (page: Page) => page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))

test('another person signs in in one tab: the other tab drops the conversation and reloads, and writes nothing of it back', async ({ context }) => {
  const first = await context.newPage()
  const second = await context.newPage()
  await adaInTwoTabs(first, second)
  await second.evaluate(() => { (window as unknown as { __notReloaded: boolean }).__notReloaded = true })

  // the second tab was never touched by a person: it reloads by itself. Wait for that load, so the question below is never asked while the page is going away.
  const reloaded = second.waitForEvent('load')
  await first.getByRole('button', { name: 'Sign in as grace' }).click()
  await reloaded
  expect(await second.evaluate(() => (window as unknown as { __notReloaded?: boolean }).__notReloaded)).toBeUndefined()
  await expect(second.getByTestId('who')).toHaveText('grace')
  await expect(second.getByTestId('conversation')).toBeEmpty()
  expect(await storedText(second)).not.toContain('only ada asked')
  expect(await storedText(first)).not.toContain('only ada asked')
})

test('the same person signing in again in the other tab: nothing is dropped, no reload', async ({ context }) => {
  const first = await context.newPage()
  const second = await context.newPage()
  await adaInTwoTabs(first, second)
  await second.evaluate(() => { (window as unknown as { __notReloaded: boolean }).__notReloaded = true })

  await first.getByRole('button', { name: 'Sign in as ada' }).click()

  await first.waitForTimeout(500)
  expect(await second.evaluate(() => (window as unknown as { __notReloaded?: boolean }).__notReloaded)).toBe(true)
  await expect(second.getByTestId('conversation')).toContainText(CONVERSATION)
  await expect(first.getByTestId('conversation')).toContainText(CONVERSATION)
})

test('the same person signs in again in tab 1 while tab 2 holds a half-filled form: tab 2 does not reload and loses nothing', async ({ context }) => {
  const first = await context.newPage()
  const second = await context.newPage()
  await adaInTwoTabs(first, second)
  await second.evaluate(() => { (window as unknown as { __notReloaded: boolean }).__notReloaded = true })
  await second.getByLabel('Half-filled form').fill('the reason I was typing when the other tab signed in')

  await first.getByRole('button', { name: 'Sign in as ada' }).click()
  await first.waitForTimeout(500)

  expect(await second.evaluate(() => (window as unknown as { __notReloaded?: boolean }).__notReloaded)).toBe(true)
  await expect(second.getByLabel('Half-filled form')).toHaveValue('the reason I was typing when the other tab signed in')
  await expect(second.getByTestId('conversation')).toContainText(CONVERSATION)
  // and the same person signing in again in tab 2 itself costs tab 2 nothing either
  await second.getByRole('button', { name: 'Sign in as ada' }).click()
  await second.waitForTimeout(500)
  expect(await second.evaluate(() => (window as unknown as { __notReloaded?: boolean }).__notReloaded)).toBe(true)
  await expect(second.getByLabel('Half-filled form')).toHaveValue('the reason I was typing when the other tab signed in')
})

test('a sign-in with no account name counts as another person in the other tab', async ({ context }) => {
  const first = await context.newPage()
  const second = await context.newPage()
  await adaInTwoTabs(first, second)

  // the second tab reloads by itself here too: wait for that load before reading it
  const reloaded = second.waitForEvent('load')
  await first.getByRole('button', { name: 'Sign in with no name' }).click()
  await reloaded

  await expect(second.getByTestId('conversation')).toBeEmpty()
  expect(await storedText(second)).not.toContain('only ada asked')
})
