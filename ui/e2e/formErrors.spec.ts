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

const accountSchema = JSON.stringify({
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
    // A third section, optional: the form is framed (sections.ts isFramed), with its section navigator.
    notes: { properties: { text: { title: 'Notes', type: 'string' } }, title: 'Notes', type: 'object' },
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

const fixturesFor = (stringSchema: string): Record<string, unknown> => ({
  'page-request-access': widget('Flex', 'page-request-access', { allowedResources: ['cards'], gap: 'middle', items: [{ resourceRefId: 'request-access-card' }], vertical: true }, [ref('request-access-card', 'cards', 'request-access-card')]),
  'request-access': widget('Form', 'request-access', {
    buttonConfig: { primary: { label: 'Create' }, secondary: { hidden: true } },
    layout: 'vertical',
    stringSchema,
    submitPost: { path: '/request-access/api/v1/requests', responses: [{ result: { status: 'info', title: 'Done' }, when: { status: [202] } }] },
    title: 'New composition',
  }),
  'request-access-card': widget('Card', 'request-access-card', { allowedResources: ['forms'], items: [{ resourceRefId: 'request-access' }], variant: 'outlined' }, [ref('request-access', 'forms', 'request-access')]),
})

const open = async (page: Page, stringSchema = accountSchema) => {
  const fixtures = fixturesFor(stringSchema)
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
  await expect(page.getByLabel('Owner').or(page.getByLabel('Summary')).first()).toBeVisible()
}

/** The field says what is wrong in words, under it, and the input is tied to that text. */
const expectMessage = async (page: Page, label: string, id: string, message: string) => {
  await expect(page.getByText(message, { exact: true })).toBeVisible()
  await expect(page.getByLabel(label)).toHaveAttribute('aria-describedby', new RegExp(`__${id}_help$`))
  await expect(page.locator(`[id$="__${id}_help"]`)).toContainText(message)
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
      const sibling = await page.evaluate(() => {
        const rect = (element: Element) => {
          const box = element.getBoundingClientRect()
          return { bottom: Math.round(box.bottom), left: Math.round(box.left), top: Math.round(box.top) }
        }
        const owner = document.querySelector<HTMLElement>('[id$="__account_owner"]')?.closest('.ant-form-item') as HTMLElement
        const following = owner.nextElementSibling as HTMLElement
        return {
          nextId: following.querySelector('input')?.id,
          nextRect: rect(following),
          ownerExplain: rect(owner.querySelector('.ant-form-item-explain') as Element),
          ownerRect: rect(owner),
        }
      })
      test.info().annotations.push({ description: JSON.stringify(sibling), type: 'owner-next-sibling' })
      console.warn('SIBLING', JSON.stringify(sibling))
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

/**
 * The gap the person sees below an error sentence: from its bottom to the top of the first label of the
 * NEXT ROW (a label whose top is below the errored field's own top, so a field beside it on the same row
 * is not it). Nothing may touch the sentence: at least the field gap, 16px.
 */
const gapBelowError = (page: Page, id: string) => page.evaluate((fieldId) => {
  const item = document.querySelector<HTMLElement>(`[id$="__${fieldId}"]`)?.closest('.ant-form-item') as HTMLElement
  const explain = item.querySelector('.ant-form-item-explain-error') as HTMLElement
  const own = item.getBoundingClientRect().top
  const tops = [...document.querySelectorAll('.ant-form-item-label label')]
    .map((label) => label.getBoundingClientRect().top)
    .filter((top) => top > own + 5)
  const nextRow = Math.min(...tops.filter((top) => top >= explain.getBoundingClientRect().top))
  return nextRow - explain.getBoundingClientRect().bottom
}, id)

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const gapSchema = JSON.stringify({
  type: 'object',
  required: ['plan', 'tail'],
  properties: {
    plan: {
      type: 'object',
      title: 'Plan',
      required: ['summary', 'followUp', 'owner', 'team', 'closing'],
      properties: {
        summary: { type: 'string', title: 'Summary', description: 'A longer description, so this field is alone on its row and not paired.' },
        followUp: { type: 'string', title: 'Follow up', description: 'A longer description, so this field is alone on its row and not paired.' },
        owner: { type: 'string', title: 'Owner' },
        team: { type: 'string', title: 'Team' },
        closing: { type: 'string', title: 'Closing note', description: 'A longer description, so this field is alone on its row and not paired.' },
      },
    },
    tail: { type: 'object', title: 'Tail', properties: { last: { type: 'string', title: 'Last' } } },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1280, 400]) {
    test.describe(`gap below an error, ${scheme} ${width}`, () => {
      test.use({ colorScheme: scheme, viewport: { height: 900, width } })

      test('a field alone on its row and a field in a paired row both leave the field gap under their error', async ({ page }) => {
        await open(page, gapSchema)
        await page.getByRole('button', { name: 'Create' }).click()
        await expect(page.locator('[id$="__plan_summary_help"]')).toBeVisible()
        await page.waitForTimeout(500)
        // (a) Summary stands alone: the next row is Follow up.
        const alone = await gapBelowError(page, 'plan_summary')
        console.warn(`GAP ${scheme} ${width} alone`, alone)
        expect.soft(alone).toBeGreaterThanOrEqual(16)
        // (b) Owner has an error and Team does not: the next row is Closing note, below the pair.
        await page.locator('[id$="__plan_team"]').fill('payments')
        await expect(page.locator('[id$="__plan_team_help"]')).toHaveCount(0)
        await page.waitForTimeout(500)
        const paired = await gapBelowError(page, 'plan_owner')
        console.warn(`GAP ${scheme} ${width} paired`, paired)
        expect.soft(paired).toBeGreaterThanOrEqual(16)
      })
    })
  }
}
