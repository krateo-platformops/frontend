import { afterEach, describe, expect, it } from 'vitest'

import { setLocale, t } from '../../i18n'

/** The repeat count on a notification groups its thousands in the viewer's language, as every other count does. */
describe('the repeat count of a notification', () => {
  afterEach(async () => { await setLocale('en') })

  it('groups a large count in English', async () => {
    await setLocale('en')
    expect(t('app.shell.notifications.repeat-count', { count: 3412 })).toBe('×3,412')
  })

  it('groups a large count in Italian (a plain number would stay 3412)', async () => {
    await setLocale('it')
    expect(t('app.shell.notifications.repeat-count', { count: 3412 })).toBe('×3.412')
  })

  it('a small count is as it was', async () => {
    await setLocale('en')
    expect(t('app.shell.notifications.repeat-count', { count: 2 })).toBe('×2')
  })
})
