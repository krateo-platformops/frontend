/**
 * A FORM RESULT'S `items`, DRAWN (frontend#1356). The fixture (`?fixture=form-result-items`) shows two Results from the first
 * render: a success one holding a Paragraph and a Button, an error one holding a one-field Form. The children are served by
 * mock, as the harness has no cluster. Light and dark, English and Italian, at 1240 and 390.
 */
import { expect, test, type Page } from '@playwright/test'

const WORDS = {
  en: { button: 'Back to the start', email: 'Email', note: 'You can close this page. A confirmation is on its way.', resend: 'Get a new link' },
  it: { button: 'Torna all’inizio', email: 'Email', note: 'Puoi chiudere questa pagina. Una conferma sta arrivando.', resend: 'Ricevi un nuovo link' },
}

const widgets = (lang: 'en' | 'it'): Record<string, { kind: string; widgetData: object }> => ({
  'error-form': {
    kind: 'Form',
    widgetData: {
      buttonConfig: { primary: { label: WORDS[lang].resend } },
      stringSchema: JSON.stringify({ properties: { email: { title: WORDS[lang].email, type: 'string' } }, required: ['email'], type: 'object' }),
      submitPost: { path: '/fixture/resend', responses: [] },
    },
  },
  'ok-button': {
    kind: 'Button',
    widgetData: { actions: { navigate: [{ id: 'go', path: '/x', type: 'navigate' }] }, clickActionId: 'go', label: WORDS[lang].button, size: 'middle', type: 'primary' },
  },
  'ok-note': { kind: 'Paragraph', widgetData: { text: WORDS[lang].note } },
})

const open = async (page: Page, width: number, mode: string, lang: 'en' | 'it') => {
  await page.setViewportSize({ height: 900, width })
  await page.addInitScript(() => localStorage.setItem('K_user', JSON.stringify({ accessToken: 'fixture' })))
  await page.route('http://127.0.0.1:9/**', async (route) => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    const { kind, widgetData } = widgets(lang)[name] ?? widgets(lang)['ok-note']
    await route.fulfill({ json: { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind, metadata: { name, namespace: 'krateo-system', uid: name }, spec: { widgetData }, status: { resourcesRefs: { items: [] }, widgetData } } })
  })
  await page.goto(`/visual/index.html?fixture=form-result-items&mode=${mode}&lang=${lang}`)
  await page.getByRole('button', { name: WORDS[lang].resend }).waitFor()
  await page.getByRole('button', { name: WORDS[lang].button }).waitFor()
  await page.evaluate(() => document.fonts.ready)
}

for (const mode of ['light', 'dark'] as const) {
  for (const lang of ['en', 'it'] as const) {
    for (const width of [1240, 390] as const) {
      test(`Result items, ${mode}, ${lang}, ${width}px`, async ({ page }) => {
        await open(page, width, mode, lang)
        // The children sit inside the Result, above its actions, and the nested Form is a Form.
        await expect(page.getByTestId('error').getByLabel(WORDS[lang].email)).toBeVisible()
        await expect(page.getByTestId('ok').getByRole('button', { name: WORDS[lang].button })).toBeVisible()
        await expect(page).toHaveScreenshot(`form-result-items-${mode}-${lang}-${width}.png`, { fullPage: true })
      })
    }
  }
}
