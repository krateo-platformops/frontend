/**
 * A WRITE SET THAT STOPS HALF-WAY FOR A VERIFICATION, AS DRAWN: the dialog that says what is already done, the message when the set does not go
 * on, and the note above the page when the confirmation cannot open by itself. English and Italian, desktop and phone, light and dark.
 */
import { expect, type Page, test } from '@playwright/test'

const DIR = process.env.SHOTS_DIR ?? 'test-results/shots'
const STRATEGIES = [{ extensions: { stepUpAcrValues: 'gold', stepUpAuthCodeURL: 'https://idp.example/auth', stepUpPath: '/oidc/stepup' }, kind: 'oidc', name: 'idp' }]
const WORDS = {
  en: { changed: 'changed in the meantime', dialog: '1 step is already done and stays', expired: 'no longer valid', note: 'Nothing was sent yet', unavailable: 'wasn’t possible', unread: 'couldn’t be read just now', unverified: 'Still to do: RoleBinding share-orders-ada' },
  it: { changed: 'è cambiato qualcosa', dialog: '1 passaggio è già stato fatto e resta', expired: 'non era più valida', note: 'Non è ancora stato inviato nulla', unavailable: 'effettuare la verifica', unread: 'non è stato possibile leggere', unverified: 'Ancora da fare: RoleBinding share-orders-ada' },
}

const shoot = async (page: Page, name: string) => {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  // Nothing runs out of the side of a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `${DIR}/${name}.png` })
}

for (const lang of ['en', 'it'] as const) {
  for (const width of [1240, 390]) {
    for (const mode of ['light', 'dark']) {
      const where = `${lang}-${width}-${mode}`
      const open = async (page: Page, query: string) => {
        await page.setViewportSize({ height: 700, width })
        await page.route('http://authn.test/strategies', (route) => route.fulfill({ contentType: 'application/json', json: STRATEGIES }))
        await page.goto(`/visual/index.html?${query}&lang=${lang}&mode=${mode}`)
      }

      test(`dialog, part already written · ${where}`, async ({ page }) => {
        await open(page, 'fixture=set-verify')
        await expect(page.getByRole('dialog')).toContainText(WORDS[lang].dialog)
        await shoot(page, `set-verify-${where}`)
      })

      for (const why of ['unverified', 'changed', 'unread', 'expired', 'unavailable'] as const) {
        test(`message, ${why} · ${where}`, async ({ page }) => {
          await open(page, `fixture=set-halted&why=${why}`)
          await expect(page.getByRole('alert')).toContainText(WORDS[lang][why])
          await shoot(page, `set-halted-${why}-${where}`)
        })
      }

      test(`note, the confirmation did not open · ${where}`, async ({ page }) => {
        await open(page, 'fixture=reopen-waits')
        await expect(page.getByRole('status')).toContainText(WORDS[lang].note)
        await shoot(page, `reopen-waits-${where}`)
      })
    }
  }
}
