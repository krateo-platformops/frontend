/**
 * The install's chat notice (`agentikoNotice`), measured in a real browser, because the defects it guards against are layout:
 * the notice drawn over the message box, outside a narrow rail, or taking the chat from the person.
 *
 *   - it lies inside the rail, above the message box, and does not overlap it, at a phone's width and at a desktop's;
 *   - it is there before the first message and stays in view in a long conversation, because it is outside the scrolling transcript;
 *   - with the credit notice too, the credit is first and the two together take at most a quarter of the rail's height, also with the
 *     longest text the schema admits (240 characters), which scrolls inside that limit instead of pushing the message box away.
 *
 * The texts are neutral examples: what an install writes there is its own.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'

const SHORT = 'This assistant is a trial. Check its answers before you rely on them.'
const LONGEST = `${'Plain words in a long notice. '.repeat(8)}`.trim().slice(0, 240)

type Box = { bottom: number; height: number; left: number; right: number; top: number }

const rect = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox()
  if (!box) { throw new Error('not rendered') }
  return { bottom: box.y + box.height, height: box.height, left: box.x, right: box.x + box.width, top: box.y }
}

const thread = (count: number) => ({
  agent: 'agentiko-a2a',
  contextId: 'c1',
  messages: Array.from({ length: count }, (_unused, index) => ({ id: `m${index}`, role: index % 2 ? 'assistant' : 'user', text: `Message number ${index} of the conversation.` })),
  sessionId: 's_notice',
  title: 'A long conversation',
  updatedAt: Date.now(),
})

const open = async (page: Page, width: number, query: string, messages = 0) => {
  await page.setViewportSize({ height: 780, width })
  await page.addInitScript((value) => {
    if (value) { localStorage.setItem('krateo.agentiko.current.v1', JSON.stringify(value)) }
  }, messages ? thread(messages) : null)
  await page.route('**/agentiko-a2a/**', (route) => (route.request().method() === 'GET' ? route.fulfill({ body: '{}', status: 200 }) : undefined))
  await page.goto(`/visual/index.html?fixture=agentiko-rail&mode=light${query}`)
  await page.evaluate(() => document.fonts.ready)
  await page.getByRole('button', { name: /^Agentiko/ }).first().click()
  const rail = page.locator('aside')
  await expect(rail.getByRole('textbox')).toBeVisible()
  return { notice: page.getByTestId('agentiko-chat-notice'), rail, textbox: rail.getByRole('textbox') }
}

/** The message box grows to its content after it first draws, so a layout measure is polled until it holds rather than read once. */
const settles = (read: () => Promise<boolean>) => expect.poll(read, { timeout: 5000 }).toBe(true)

for (const width of [390, 1240]) {
  test(`the notice is inside the rail, above the message box, before the first message (${width}px)`, async ({ page }) => {
    const { notice, rail, textbox } = await open(page, width, `&notice-en=${encodeURIComponent(SHORT)}`)
    await settles(async () => {
      const [box, railBox, textBox] = await Promise.all([rect(notice), rect(rail), rect(textbox)])
      return box.left >= railBox.left && box.right <= railBox.right && box.bottom <= textBox.top && box.bottom <= railBox.bottom
    })
  })

  test(`it stays in view in a long conversation (${width}px)`, async ({ page }) => {
    const { notice, rail } = await open(page, width, `&notice-en=${encodeURIComponent(SHORT)}`, 60)
    await rail.getByText('Message number 59 of the conversation.').scrollIntoViewIfNeeded()
    await settles(async () => {
      const [box, railBox] = await Promise.all([rect(notice), rect(rail)])
      return box.top >= railBox.top && box.bottom <= railBox.bottom
    })
  })
}

test('with the credit notice: credit first, and together at most a quarter of the rail (390px)', async ({ page }) => {
  const { notice, rail, textbox } = await open(page, 390, `&credit=trial&notice-en=${encodeURIComponent(SHORT)}`)
  const credit = page.getByTestId('agentiko-credit-notice')
  await settles(async () => {
    const [creditBox, noticeBox, railBox, textBox] = await Promise.all([rect(credit), rect(notice), rect(rail), rect(textbox)])
    return creditBox.top < noticeBox.top && creditBox.bottom <= noticeBox.top + 1 && noticeBox.bottom <= textBox.top
      && noticeBox.bottom - creditBox.top <= railBox.height / 4 + 1
  })
})

test('the longest text the schema admits stays inside a quarter of the rail and leaves the message box in reach (390px)', async ({ page }) => {
  const { rail, textbox } = await open(page, 390, `&credit=trial&notice-en=${encodeURIComponent(LONGEST)}`)
  const wrapper = page.getByTestId('agentiko-chat-notice').locator('xpath=..')
  await settles(async () => {
    const [wrapperBox, railBox, textBox] = await Promise.all([rect(wrapper), rect(rail), rect(textbox)])
    return wrapperBox.height <= railBox.height / 4 + 1 && wrapperBox.bottom <= textBox.top && textBox.bottom <= railBox.bottom
  })
})
