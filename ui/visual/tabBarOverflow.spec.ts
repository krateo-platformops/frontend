/**
 * TABS THAT DO NOT FIT THEIR BAR, WITHOUT THE "…" BUTTON, in a real browser at 390 px. TabBar hides antd's overflow button from a screen
 * reader (a tablist may own only tabs), which is right only while two things hold, and both are measured here:
 *   - the hidden button is never a tab stop: something focusable that is hidden is a fault of its own;
 *   - every tab, the ones past the edge included, is in the accessibility tree by its name, takes the focus from the arrow keys, and is then
 *     on the screen; Enter opens it.
 */
import { expect, type Page, test } from '@playwright/test'

const NAMES = ['Overview', 'Policies', 'Sessions', 'Permissions', 'Telemetry', 'Cost and usage', 'Settings']

const open = async (page: Page) => {
  await page.setViewportSize({ height: 700, width: 390 })
  await page.goto('/visual/index.html?fixture=tab-bar-overflow&mode=light')
  await page.evaluate(() => document.fonts.ready)
  // The case is the one meant: the button is drawn, and the last tab is past the edge.
  await expect(page.locator('.ant-tabs-nav-more')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Settings' })).not.toBeInViewport()
}

/** A tab by the end of its name: while it has the focus antd puts its place in front, for a screen reader ("Tab 1 of 7"). */
const tabOf = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`${name}$`) })

/** Whether the whole tab is inside the part of the bar that is not cut off. */
const isInBar = (page: Page, name: string) => tabOf(page, name).evaluate((tab) => {
  const bar = tab.closest('.ant-tabs-nav-wrap')!.getBoundingClientRect()
  const box = tab.getBoundingClientRect()
  return box.left >= bar.left - 1 && box.right <= bar.right + 1
})

test('the hidden overflow button is not a tab stop, forwards or backwards', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('tablist').getByRole('button')).toHaveCount(0)

  const stops: string[] = []
  const walk = async (key: 'Shift+Tab' | 'Tab', until: string) => {
    for (let step = 0; step < 8 && stops.at(-1) !== until; step += 1) {
      // eslint-disable-next-line no-await-in-loop -- each press needs the focus the one before it left
      await page.keyboard.press(key)
      // eslint-disable-next-line no-await-in-loop -- as above
      stops.push(await page.evaluate(() => {
        const element = document.activeElement!
        return element.matches('.ant-tabs-nav-more') ? 'THE HIDDEN BUTTON' : `${element.getAttribute('role') ?? 'button'}: ${element.textContent}`
      }))
    }
  }
  await page.getByRole('button', { name: 'Before' }).focus()
  await walk('Tab', 'button: After')
  await walk('Shift+Tab', 'button: Before')
  expect(stops, 'the tabs are one stop').toContainEqual(expect.stringMatching(/^tab: .*Overview$/))
  expect(stops).toContain('button: After')
  expect(stops.at(-1)).toBe('button: Before')
  expect(stops).not.toContain('THE HIDDEN BUTTON')
})

test('every tab is announced and reached with the arrow keys, and scrolls into the bar', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('tab')).toHaveText(NAMES)

  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  for (const [index, name] of NAMES.entries()) {
    /* eslint-disable no-await-in-loop -- each press needs the focus the one before it left */
    if (index > 0) { await page.keyboard.press('ArrowRight') }
    await expect(tabOf(page, name), `the arrow key reaches ${name}`).toBeFocused()
    await expect(tabOf(page, name), 'its place among all the tabs is said').toContainText(`Tab ${index + 1} of ${NAMES.length}`)
    await expect.poll(() => isInBar(page, name), `${name} is whole inside the bar once it has the focus`).toBe(true)
    /* eslint-enable no-await-in-loop */
  }

  await page.keyboard.press('Enter')
  await expect(page.getByRole('tab', { name: 'Settings', selected: true })).toBeFocused()
  await expect(page.getByRole('tabpanel', { name: 'Settings' })).toContainText('Content of Settings')
})
