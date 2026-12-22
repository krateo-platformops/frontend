import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { type BrowserContext, expect, test } from '@playwright/test'

import { comparePages, guardWrites, type PageResult, walkPortal } from './walk'

/** Opens every page of an installed portal and reports what is wrong with it. How to run it: README.md. */

const OUT = process.env.LIVE_OUTPUT ?? 'test-results/e2e-live'
const LANGUAGES = [{ lang: 'en', locale: 'en-US' }, { lang: 'it', locale: 'it-IT' }]
const PERSON_SIGNS_IN = process.env.PORTAL_SIGN_IN === 'person'

/** Signs in as whoever the caller says. The session stays in the browser's memory: this suite writes none of it to disk. */
const signIn = async (context: BrowserContext): Promise<void> => {
  const page = await context.newPage()
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  if (!PERSON_SIGNS_IN) {
    const { PORTAL_PASSWORD: password, PORTAL_USERNAME: username } = process.env
    if (!username || !password) { throw new Error('Set PORTAL_USERNAME and PORTAL_PASSWORD, or PORTAL_SIGN_IN=person to sign in by hand.') }
    const secret = page.locator('input[type="password"]').first()
    await secret.waitFor()
    await page.locator('input[id$="_username"]').first().fill(username)
    await secret.fill(password)
    await secret.press('Enter')
  }
  await page.waitForURL((url) => !/^\/(login|auth)/.test(url.pathname), { timeout: PERSON_SIGNS_IN ? 300_000 : 60_000 })
  await page.waitForFunction(() => localStorage.getItem('K_user') !== null)
  await page.close()
}

const row = ({ findings, lang, notes, path, viewport }: PageResult): string => (
  `| ${path} | ${viewport} | ${lang} | ${findings.length > 0 ? `FAIL: ${findings.join('; ')}` : 'pass'}${notes.length > 0 ? ` (${notes.join('; ')})` : ''} |`.replaceAll('\n', ' ')
)

test('every page the navigation lists opens and reads correctly', async ({ browser }) => {
  mkdirSync(OUT, { recursive: true })
  const first = await browser.newContext({ locale: LANGUAGES[0].locale })
  await signIn(first)
  // In memory only: the second language is the same person in a browser with another language.
  const session = await first.storageState()

  const walkIn = async (context: BrowserContext, asked: string) => {
    const refusedWrites = await guardWrites(context)
    const report = await walkPortal(context, {
      onFailure: async (page, { path, viewport }) => {
        await page.screenshot({ fullPage: true, path: join(OUT, `${path.replaceAll('/', '_')}-${viewport}-${asked}.png`) })
      },
    })
    await context.close()
    return { ...report, refusedWrites }
  }
  const [english, italian] = LANGUAGES
  const reports = [
    await walkIn(first, english.lang),
    await walkIn(await browser.newContext({ locale: italian.locale, storageState: session }), italian.lang),
  ]

  const [{ pages, parameterised }] = reports
  const expectedFile = process.env.PORTAL_EXPECTED_PAGES
  const against = expectedFile ? comparePages(pages, (JSON.parse(readFileSync(expectedFile, 'utf8')) as { pages: string[] }).pages) : undefined
  // A person's own language setting wins over the browser's, so say which language was really checked.
  const seen = [...new Set(reports.flatMap(({ results }) => results.map((result) => result.lang)))]
  const unseen = LANGUAGES.map(({ lang }) => lang).filter((lang) => !seen.includes(lang))
  const refused = [...new Set(reports.flatMap(({ refusedWrites }) => refusedWrites))]
  const results = reports.flatMap((report) => report.results)

  writeFileSync(join(OUT, 'report.json'), JSON.stringify({ against, languages: seen, pages, parameterised, refusedWrites: refused, results }, null, 2))
  writeFileSync(join(OUT, 'report.md'), [
    `Pages found in the navigation: ${pages.length}`,
    against ? `Missing against the expected list: ${against.missing.join(', ') || 'none'}. Not in that list: ${against.extra.join(', ') || 'none'}.` : 'No expected list given, so a page that was never installed is not noticed.',
    `Need an object to open, not checked: ${parameterised.join(', ') || 'none'}`,
    `Languages checked: ${seen.join(', ')}${unseen.length > 0 ? `. NOT checked: ${unseen.join(', ')} (the person's own language setting decides)` : ''}`,
    `Writes refused: ${refused.join(', ') || 'none'}`,
    '',
    '| Page | Size | Language | Result |',
    '|---|---|---|---|',
    ...results.map(row),
    '',
  ].join('\n'))

  expect.soft(pages.length, 'the navigation lists at least one page').toBeGreaterThan(0)
  expect.soft(against?.missing ?? [], 'every expected page is in the navigation').toEqual([])
  expect.soft(refused, 'opening pages writes nothing').toEqual([])
  expect.soft(results.filter(({ findings }) => findings.length > 0).map(row), 'pages with findings').toEqual([])
})
