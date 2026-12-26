/**
 * THE BLOCKED VERIFICATION WINDOW, AS DRAWN. When the browser refuses the verification window the dialog stays, with a view of its own: the
 * sentence, "Verify on the full page" (beside a line that says what is lost, only for an action fired from a Form), Cancel and Try again.
 * After coming back from the full page with nothing to reopen, a note above the page says what was not sent.
 *
 * The fixture (blockedVerifyFixture.tsx) opens the REAL dialog (runVerifyingConfirm) with window.open refusing. Each picture is the dialog,
 * or the note, in English and Italian, on a desktop and on a phone. Focus stays on Try again, and Tab walks link, Cancel, Try again.
 */
import { expect, type Page, test } from '@playwright/test'

const SIZES = [{ height: 600, name: '1240', width: 1240 }, { height: 700, name: '390', width: 390 }]
const STRATEGIES = [{ extensions: { stepUpAcrValues: 'gold', stepUpAuthCodeURL: 'https://idp.example/auth', stepUpPath: '/oidc/stepup' }, kind: 'oidc', name: 'idp' }]

// The pointer is parked in the corner before each picture: it stays where Verify was clicked, and the dialog moves under it, which would give
// whatever button lands there its hover look. The screenshot waits for two identical frames, so the hover transition is over before it is taken.
const parkPointer = async (page: Page) => { await page.mouse.move(0, 0) }

const open = async (page: Page, url: string, width: number, height: number) => {
  await page.setViewportSize({ height, width })
  await page.route('http://authn.test/strategies', (route) => route.fulfill({ contentType: 'application/json', json: STRATEGIES }))
  await page.goto(url)
}

for (const lang of ['en', 'it'] as const) {
  for (const { height, name, width } of SIZES) {
    for (const from of ['form', 'button'] as const) {
      test(`blocked view from a ${from} · ${lang} · ${name}`, async ({ page }) => {
        await open(page, `/visual/index.html?fixture=blocked-verify&from=${from}&lang=${lang}`, width, height)
        const dialog = page.locator('.ant-modal-confirm').first()
        await dialog.locator('.ant-btn-primary').click()
        await dialog.locator('[data-testid="step-up-blocked"]').waitFor()
        // The line that says what is lost belongs to a Form's action only.
        await expect(dialog.locator('[data-testid="step-up-lost"]')).toHaveCount(from === 'form' ? 1 : 0)
        // Focus stays where the click was (Try again), and Tab reaches the link, then Cancel.
        const okName = await page.evaluate(() => document.activeElement?.textContent)
        expect(okName).toBe(await dialog.locator('.ant-btn-primary').textContent())
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(dialog.locator('[data-testid="step-up-full-page"]')).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(dialog.locator('.ant-btn-default')).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(dialog.locator('.ant-btn-primary')).toBeFocused()
        await parkPointer(page)
        await expect(dialog).toHaveScreenshot(`blocked-${from}-${lang}-${name}.png`)
      })
    }
    for (const after of ['form', 'again'] as const) {
      test(`note after coming back, ${after} · ${lang} · ${name}`, async ({ page }) => {
        await open(page, `/visual/index.html?fixture=verified-note&after=${after}&lang=${lang}`, width, height)
        const note = page.getByRole('status')
        await note.waitFor()
        await parkPointer(page)
        await expect(note).toHaveScreenshot(`note-${after}-${lang}-${name}.png`)
      })
    }
  }
}
