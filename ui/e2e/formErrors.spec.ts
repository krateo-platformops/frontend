/**
 * Errors in every section of a form are findable: a failed submit counts the failing fields on each
 * section of the navigator and in the action bar, and "Go to next" moves focus to the next one,
 * showing its section first.
 *
 * snowplow and the config are mocked with `page.route`; nothing leaves the machine. The form is the
 * public request-access page's (a Form needs no session there), with a two-section schema.
 */
import { expect, test, type Page } from '@playwright/test'

const INIT = '/call?resource=layouts&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-shell&namespace=krateo-system'

const widget = (kind: string, name: string, widgetData: Record<string, unknown>, refs: unknown[] = []) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { name, namespace: 'krateo-public', uid: `uid-${name}` },
  spec: { widgetData },
  status: { resourcesRefs: { items: refs }, widgetData },
})
const ref = (id: string, resource: string, name: string) => ({
  allowed: true,
  id,
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=krateo-public`,
  payload: {},
  verb: 'GET',
})

const stringSchema = JSON.stringify({
  properties: {
    account: {
      properties: {
        owner: { title: 'Owner', type: 'string' },
        team: { title: 'Team', type: 'string' },
      },
      required: ['owner', 'team'],
      title: 'Account',
      type: 'object',
    },
    storage: {
      properties: { size: { title: 'Storage size', type: 'string' } },
      required: ['size'],
      title: 'Storage',
      type: 'object',
    },
  },
  required: ['account', 'storage'],
  type: 'object',
})

const fixtures: Record<string, unknown> = {
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'request-access-card' }], vertical: true }, [ref('request-access-card', 'cards', 'request-access-card')]),
  'request-access': widget('Form', 'request-access', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    layout: 'vertical',
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'info', title: 'Done' }, when: { status: [202] } }] },
    title: 'New composition',
  }),
  'request-access-card': widget('Card', 'request-access-card', { allowedResources: ['forms'], items: [{ resourceRefId: 'request-access' }], variant: 'outlined' }, [ref('request-access', 'forms', 'request-access')]),
}

const open = async (page: Page) => {
  const snowplow = 'http://localhost:4174/sp'
  await page.route('**/config/config.json', (route) => route.fulfill({
    body: JSON.stringify({
      api: { AUTHN_API_BASE_URL: `${snowplow}/authn`, EVENTS_API_BASE_URL: `${snowplow}/events`, EVENTS_PUSH_API_BASE_URL: `${snowplow}/events`, INIT, PUBLIC_POST_PATHS: '/request-access/api/v1/', SNOWPLOW_API_BASE_URL: snowplow },
      params: { DELAY_SAVE_NOTIFICATION: '10000', FRONTEND_NAMESPACE: 'krateo-system', PUBLIC_NAMESPACE: 'krateo-public' },
    }),
    contentType: 'application/json',
  }))
  await page.route('**/sp/**', (route) => {
    const body = fixtures[new URL(route.request().url()).searchParams.get('name') ?? '']
    return route.fulfill({ body: JSON.stringify(body ?? { message: 'not found' }), contentType: 'application/json', status: body ? 200 : 404 })
  })
  await page.goto('/public/request-access')
  await expect(page.getByLabel('Owner')).toBeVisible()
}

/** The field says what is wrong in words, under it, and the input is tied to that text. */
const expectMessage = async (page: Page, label: string, id: string, message: string) => {
  await expect(page.getByText(message, { exact: true })).toBeVisible()
  await expect(page.getByLabel(label)).toHaveAttribute('aria-describedby', `${id}_help`)
  await expect(page.locator(`#${id}_help`)).toContainText(message)
}

const shot = async (page: Page, name: string) => {
  if (process.env.FORM_SHOTS) { await page.screenshot({ path: `${process.env.FORM_SHOTS}/${name}.png` }) }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme, viewport: { height: 700, width: 1100 } })

    test('a failed submit counts the errors of both sections, and Go to next moves focus to the second', async ({ page }) => {
      await open(page)
      await shot(page, `before-submit-${scheme}`)
      await page.getByRole('button', { name: 'Create' }).click()

      const rail = page.locator('nav').filter({ hasText: 'Storage' })
      await expect(rail.getByRole('button', { name: /Account/ })).toContainText('2 errors')
      await expect(rail.getByRole('button', { name: /Storage/ })).toContainText('1 error')
      await expect(rail.getByRole('button', { name: /Account/ })).toHaveAttribute('aria-current', 'true')

      const status = page.locator('[data-form-attention]')
      await expect(status).toContainText('3 fields need attention')
      await expect(status).toContainText('Owner, Team, Storage size')
      await expect(page.getByLabel('Owner')).toBeFocused()
      await expectMessage(page, 'Owner', 'account_owner', 'Owner is required')
      await expectMessage(page, 'Team', 'account_team', 'Team is required')
      await page.waitForTimeout(500)
      // Below an error sentence there is the field gap (16px) before the next label, as there is below a field without one (mockup screen 06).
      const gap = await page.evaluate(() => {
        const owner = document.getElementById('account_owner')?.closest('.ant-form-item') as HTMLElement
        const explain = owner.querySelector('.ant-form-item-explain-error') as HTMLElement
        const next = (owner.nextElementSibling as HTMLElement).querySelector('label') as HTMLElement
        return next.getBoundingClientRect().top - explain.getBoundingClientRect().bottom
      })
      expect(gap).toBeGreaterThanOrEqual(16)
      await shot(page, `after-submit-${scheme}`)

      const next = status.getByRole('button', { name: 'Go to next' })
      await next.click()
      await expect(page.getByLabel('Team')).toBeFocused()
      await next.click()
      // The second section was hidden: it is shown, and the field has focus.
      await expect(page.getByLabel('Storage size')).toBeFocused()
      await expect(page.getByLabel('Storage size')).toBeVisible()
      await expect(rail.getByRole('button', { name: /Storage/ })).toHaveAttribute('aria-current', 'true')
      await shot(page, `after-go-to-next-${scheme}`)

      // Fixing a field updates the counts.
      await page.getByLabel('Storage size').fill('1Gi')
      await expect(rail.getByRole('button', { name: /Storage/ })).not.toContainText('error')
      await expect(status).toContainText('2 fields need attention')
    })
  })
}
