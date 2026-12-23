import { useEffect, useMemo } from 'react'

import { usePublicSourceRead } from '../../hooks/usePublicSource'
import { useTranslation } from '../../i18n'
import { useWidgetTransport } from '../../transport/widgetTransport'

/**
 * WHY A PUBLIC FORM CANNOT BE SENT, said before anybody fills it in (undefined when nothing says so).
 *
 *  - The page's allowlist (config `PUBLIC_POST_PATHS`) does not admit the path the form posts to (`submitPost`): known at once, with no
 *    request, from the transport's own check (`postRefusal`). A `fieldChecks` path the allowlist refuses does NOT lock the form: that check
 *    simply gives no answer (fieldCheck.tsx mapCheckOutcome) and a send does not wait for it, so the form can still be sent.
 *  - The form says its service has to answer (`submitNeedsSource`) and the read of its `publicSource` CLEARLY failed: a 404, a 5xx
 *    or no answer at all. A 429 (busy), another 4xx, a body that is not JSON, a path off the allowlist and a read still loading
 *    leave the form usable: the send itself still decides, and says so with its own answer.
 */
export const usePostReadinessState = ({ needsSource, paths, sourcePath }: { needsSource: boolean | undefined; paths: readonly string[]; sourcePath: string | undefined }): { reason: string | undefined; retry: (() => void) | undefined } => {
  const { t } = useTranslation()
  const { postRefusal } = useWidgetTransport()
  const read = usePublicSourceRead(needsSource === true ? sourcePath : undefined)
  const key = paths.join('\n')
  const refused = useMemo(() => {
    if (!postRefusal) { return undefined }
    return key.split('\n')
      .filter(Boolean)
      .map((path) => postRefusal(path))
      .find((reason) => reason !== undefined)
  }, [postRefusal, key])
  // The reason names a path and an allowlist: for whoever maintains the page, so it goes to the console, once, not to the visitor.
  useEffect(() => {
    if (refused !== undefined) { console.error(`This form cannot be sent from this page: ${refused}`) }
  }, [refused])
  if (refused !== undefined) { return { reason: t('app.widgets.form.post-unavailable'), retry: undefined } }
  // A service that did not answer may be back in a moment: the person can ask again, and the window's focus or the connection coming back asks too.
  if (needsSource === true && read?.verdict === 'down') { return { reason: t('app.widgets.form.service-unreachable'), retry: read.retry } }
  return { reason: undefined, retry: undefined }
}

/** Only the reason (see `usePostReadinessState` for the reason with its way to ask again). */
export const usePostReadiness = (props: Parameters<typeof usePostReadinessState>[0]): string | undefined => usePostReadinessState(props).reason
