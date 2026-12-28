import { expect, test } from '@playwright/test'

/**
 * The sign-in page of an install with a saved own name, at 390 and 1240, in English and Italian (pictures in the test's output folder):
 * with an own logo the name replaces the product name ("to Acme Cloud"); with the bundled logo the product name stays and the name follows it;
 * with no name the line is as it was.
 */
const CASES = [
  { id: 'own-logo-and-name', logo: '1', name: 'Acme Cloud', words: { en: 'to Acme Cloud', it: 'a Acme Cloud' } },
  { id: 'name-with-bundled-logo', logo: '0', name: 'Acme Cloud', words: { en: 'to Krateo PlatformOps · Acme Cloud', it: 'a Krateo PlatformOps · Acme Cloud' } },
  { id: 'no-name', logo: '0', name: '', words: { en: 'to Krateo PlatformOps', it: 'a Krateo PlatformOps' } },
] as const

for (const lang of ['en', 'it'] as const) {
  for (const width of [390, 1240]) {
    for (const one of CASES) {
      test(`the line under the heading: ${one.id} · ${lang} · ${width}`, async ({ page }, testInfo) => {
        await page.route('**/strategies', (route) => route.fulfill({ body: JSON.stringify([{ kind: 'basic', path: '/basic/login' }]), contentType: 'application/json' }))
        await page.setViewportSize({ height: 800, width })
        await page.goto(`/visual/index.html?fixture=sign-in-own-name&lang=${lang}&mode=light${one.name ? `&name=${encodeURIComponent(one.name)}` : ''}&logo=${one.logo}`)
        await expect(page.getByText(one.words[lang], { exact: true })).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0)
        await page.screenshot({ path: testInfo.outputPath(`sign-in-${one.id}-${lang}-${width}.png`) })
      })
    }
  }
}
