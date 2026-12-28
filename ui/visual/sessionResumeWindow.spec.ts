import { expect, test, type Page } from '@playwright/test'

/**
 * The session dialog of a redirect-only install, signing in again in a small window, drawn in each state, at 390 and 1240, in English and
 * Italian (pictures in the test's output folder). Measured: the sentence and its buttons are on screen and inside the viewport, the window's
 * "lost text" line is there only when a form with changes is open, and the page has no sideways scroll.
 */
const WORDS = {
  en: {
    again: 'Open the window',
    blocked: 'Your browser didn’t open the sign-in window.',
    closed: 'The sign-in window was closed before you finished.',
    kept: 'Your page and what you were doing stay as they are.',
    onThisPage: 'Sign in on this page instead',
    secondStep: 'This sign-in needs one more step that can’t be done in the window.',
    unsaved: 'You’ll come back to this page, but what you typed and didn’t save will be lost.',
    waiting: 'Go to the other window to finish signing in. This page stays as it is.',
  },
  it: {
    again: 'Apri la finestra',
    blocked: 'Il browser non ha aperto la finestra di accesso.',
    closed: 'La finestra di accesso è stata chiusa prima che finissi.',
    kept: 'La tua pagina e ciò che stavi facendo restano com’erano.',
    onThisPage: 'Accedi invece in questa pagina',
    secondStep: 'Questo accesso richiede un altro passaggio che non si può fare nella finestra.',
    unsaved: 'Tornerai a questa pagina, ma quello che hai scritto e non hai salvato andrà perso.',
    waiting: 'Completa l’accesso nell’altra finestra. Questa pagina resta com’è.',
  },
} as const

type Lang = keyof typeof WORDS
const STATES = ['waiting', 'blocked', 'closed', 'second-step'] as const

const open = async (page: Page, width: number, lang: Lang, state: string, dirty: boolean) => {
  await page.setViewportSize({ height: 760, width })
  await page.goto(`/visual/index.html?fixture=session-resume-window&state=${state}&lang=${lang}&dirty=${dirty ? 1 : 0}&mode=light`)
  await page.evaluate(() => document.fonts.ready)
  await page.getByRole('button', { name: 'Sign in with SSO' }).click()
  if (state === 'closed') {
    await page.evaluate(() => { (window as unknown as { __resumeWindow: { closed: boolean } }).__resumeWindow.closed = true })
  }
  if (state === 'second-step') {
    await page.waitForFunction(() => (window as unknown as { __resumeWindow: { location: { href: string } } }).__resumeWindow.location.href.includes('state='))
    await page.evaluate(() => {
      const probe = window as unknown as { __resumeAnswer: { body: unknown; status: number }; __resumeWindow: { location: { href: string } } }
      probe.__resumeAnswer = { body: { code: 403, details: { causes: [{ reason: 'SecondFactorRequired' }] }, kind: 'Status' }, status: 403 }
      const state = new URL(probe.__resumeWindow.location.href).searchParams.get('state')
      const event = new MessageEvent('message', { data: { code: 'c', state, type: 'krateo-resume' }, origin: window.location.origin })
      Object.defineProperty(event, 'source', { value: probe.__resumeWindow })
      window.dispatchEvent(event)
    })
  }
}

for (const lang of ['en', 'it'] as const) {
  for (const width of [390, 1240]) {
    for (const state of STATES) {
      test(`the dialog says "${state}" and offers the way on · ${lang} · ${width}`, async ({ page }, testInfo) => {
        const words = WORDS[lang]
        const dirty = state !== 'waiting'
        await open(page, width, lang, state, dirty)
        const text = { blocked: words.blocked, closed: words.closed, 'second-step': words.secondStep, waiting: words.waiting }[state]
        await expect(page.getByText(text)).toBeVisible({ timeout: 4000 })
        if (state === 'waiting') {
          await expect(page.getByText(words.unsaved)).toHaveCount(0)
          // the waiting sentence already says it: the page stays as it is is not said a second time
          await expect(page.getByText(words.kept)).toHaveCount(0)
        } else {
          await expect(page.getByText(words.unsaved)).toBeVisible()
          const redirect = page.getByRole('button', { name: words.onThisPage })
          await expect(redirect).toBeVisible()
          const box = (await redirect.boundingBox())!
          expect(box.x, 'the button is inside the viewport (left)').toBeGreaterThanOrEqual(0)
          expect(box.x + box.width, 'the button is inside the viewport (right)').toBeLessThanOrEqual(width)
          await expect(page.getByRole('button', { name: words.again })).toHaveCount(state === 'second-step' ? 0 : 1)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(0)
        await page.screenshot({ path: testInfo.outputPath(`resume-window-${state}-${lang}-${width}.png`) })
      })
    }
  }
}

test('no form with changes open: the dialog says the same, without what would be lost', async ({ page }) => {
  await open(page, 390, 'en', 'blocked', false)
  await expect(page.getByText(WORDS.en.blocked)).toBeVisible()
  await expect(page.getByText(WORDS.en.unsaved)).toHaveCount(0)
  await expect(page.getByRole('button', { name: WORDS.en.onThisPage })).toBeVisible()
})
