/**
 * THE SHELL'S STATICALLY KNOWN PARTS, READ AT MOUNT, NOT AFTER THE LAYOUT HAS RENDERED.
 *
 * The header's `header-context` flex is built from config alone (its namespace is INIT's), yet its read
 * started only when the header rendered, after the app-shell answered and the Layout drew: ~95 ms after
 * the answer against ~53 ms for the Layout's prefetched children (snowplow's bench, run 32). Its
 * endpoint is known at shell mount, so it is read there, in parallel with INIT and the NAV Menu, under
 * exactly the key HeaderContext's own query uses (chrome scope: no route params, no page query), and
 * its own children follow as they do for any prefetched widget. HeaderContext then finds the answer in
 * the cache or the read in flight and makes none of its own.
 *
 * The Layout's `effects` (the Theme) are not known from config; they come with the app-shell's answer
 * and are prefetched with its other children (RefChild/renderedChildren.ts).
 */
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useConfigContext } from '../../context/ConfigContext'
import { prefetchWidgets } from '../../hooks/prefetchChildren'
import { isWidgetLiveRefreshEnabled } from '../../hooks/refreshSse'
import { buildExtrasParam } from '../../hooks/useWidgetQuery'
import { useWidgetTransport } from '../../transport/widgetTransport'
import { getUserInfo } from '../../utils/getUserInfo'

import { headerContextEndpoint } from './headerContextEndpoint'

const ShellStaticPrefetch = () => {
  const { config } = useConfigContext()
  const transport = useWidgetTransport()
  const queryClient = useQueryClient()
  const endpoint = headerContextEndpoint(config?.api.INIT)
  const baseUrl = config?.api.SNOWPLOW_API_BASE_URL
  const identityInjected = config?.api.SNOWPLOW_IDENTITY_INJECTION
  const liveRefresh = config ? isWidgetLiveRefreshEnabled(config) : false

  useEffect(() => {
    if (!baseUrl) { return }
    let mounted = true
    // What a chrome-scope widget sends (useWidgetQuery): no route params, no page query, no caller extras.
    const { displayName, username } = getUserInfo()
    const injectIdentity = !identityInjected && transport.identity === 'signed-in'
    prefetchWidgets(queryClient, [endpoint], {
      baseUrl,
      childExtrasParam: buildExtrasParam(new URLSearchParams(), {}, displayName, username, injectIdentity),
      extrasInBody: false,
      isWanted: () => mounted,
      liveRefresh: liveRefresh && transport.live,
      search: new URLSearchParams(),
      transport,
    })
    return () => { mounted = false }
  }, [baseUrl, endpoint, identityInjected, liveRefresh, queryClient, transport])

  return null
}

export default ShellStaticPrefetch
