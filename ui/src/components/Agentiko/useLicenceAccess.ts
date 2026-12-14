import { useEffect, useState } from 'react'

import { useConfigContext } from '../../context/ConfigContext'
import { useWidgetTransport } from '../../transport/widgetTransport'

import { readMayNotActivate } from './licenceAccess'

/**
 * Whether the locked rail should offer "Activate licence" to this person (licenceAccess.ts): true until a read says,
 * definitely, that they may not. Read once each time the locked rail opens; a failed read keeps the button.
 */
export const useCanActivateLicence = (open: boolean): boolean => {
  const { fetch } = useWidgetTransport()
  const { config } = useConfigContext()
  const endpoint = config?.api.LICENCE_ACCESS
  const snowplowBaseUrl = config?.api.SNOWPLOW_API_BASE_URL
  const [mayNot, setMayNot] = useState(false)

  useEffect(() => {
    if (!open || !endpoint || !snowplowBaseUrl) { return undefined }
    let current = true
    readMayNotActivate(fetch, snowplowBaseUrl, endpoint).then(
      (no) => { if (current) { setMayNot(no) } },
      (error: unknown) => { console.error('agentiko: could not read who may activate the licence, so the button stays:', error) },
    )

    return () => { current = false }
  }, [endpoint, fetch, open, snowplowBaseUrl])

  return !mayNot
}
