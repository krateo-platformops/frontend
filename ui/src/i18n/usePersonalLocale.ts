import { useCallback } from 'react'

import { useConfigContext } from '../context/ConfigContext'
import { useWidgetTransport } from '../transport/widgetTransport'

import { noteLocaleChosen, useLocaleBootState } from './LocaleBoot'
import type { Locale } from './i18n'
import { writePersonalLocale } from './personalLocale'

/**
 * What the account menu's language switcher needs: whether the person has a store to keep a choice in
 * (the read's `available`: the dashboard's own answer, so the two never disagree), and how to keep it.
 *
 * `save` resolves only once the apiserver accepted the write, and throws otherwise. The caller applies
 * the language (`setLocale`) AFTER it resolves, so the portal never shows a language it could not keep.
 */
export const usePersonalLocale = () => {
  const { config } = useConfigContext()
  const transport = useWidgetTransport()
  const { read } = useLocaleBootState()
  const base = config?.api.SNOWPLOW_API_BASE_URL

  const save = useCallback(async (locale: Locale): Promise<void> => {
    if (!read || !base) { throw new Error('personal settings are not enabled on this platform') }
    await writePersonalLocale(transport.fetch, base, read, locale)
    noteLocaleChosen(locale)
  }, [base, read, transport])

  return { available: read?.available ?? false, save }
}
