/**
 * WHO IS SHOWN "Activate licence". Most people in a tenant cannot buy or switch on a licence, so a button that leads
 * nowhere for them is a dead end. The portal's `agentiko-licence-access` RESTAction (config `api.LICENCE_ACCESS`) asks,
 * AS THE PERSON, whether they may patch the frontend's config ConfigMap, where the licence switch (`AGENTIKO_AVAILABLE`)
 * lives. Its `.status` is `{ allowed, evaluated }`.
 *
 * HIDDEN ONLY ON A DEFINITE NO: `evaluated: true` and `allowed: false`. An unset key, a failed read, an answer in a
 * shape this frontend does not know, or a review that could not be made (`evaluated: false`) all SHOW the button: a
 * check that cannot be made must not hide a working action. "Ask your administrator" is there either way.
 */
import { WIDGET_READ_DEADLINE_MS, withDeadline } from '../../hooks/widgetRequest'
import type { TransportFetch } from '../../transport/widgetTransport'

const asRecord = (value: unknown): Record<string, unknown> | null =>
  ((typeof value === 'object' && value !== null && !Array.isArray(value)) ? value as Record<string, unknown> : null)

/** Whether the read says, definitely, that this person may not activate the licence. Anything else: they may (or it is not known). */
export const definitelyMayNotActivate = (body: unknown): boolean => {
  const status = asRecord(asRecord(body)?.status)

  return status?.evaluated === true && status.allowed === false
}

/** One read: true when the person is definitely not allowed. Throws on any transport failure (the caller shows the button). */
export const readMayNotActivate = (fetchImpl: TransportFetch, snowplowBaseUrl: string, endpoint: string): Promise<boolean> =>
  withDeadline(async (signal) => {
    const response = await fetchImpl(`${snowplowBaseUrl.replace(/\/+$/, '')}${endpoint}`, { headers: { Accept: 'application/json' }, signal })
    if (!response.ok) {
      throw new Error(`the licence access read answered ${response.status}`)
    }

    return definitelyMayNotActivate(await response.json())
  }, undefined, WIDGET_READ_DEADLINE_MS)
