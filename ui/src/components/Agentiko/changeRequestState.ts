/**
 * WHAT HAS BECOME OF THE CHANGE REQUEST A PUBLISH OPENED — read from the object the platform keeps for it,
 * with the caller's own rights (the same snowplow `/call` read the publish status uses).
 *
 * The builder-publish composition opens the change request as a `PullRequest` custom resource
 * (`<publish>-pr`, pullrequests.github.krateo.io) once every file is committed. The provider writes its
 * `status.state` (open | closed), `status.merged` and, from github-provider-kog 0.3.2, `status.merged_at`.
 * MERGED IS THE PROVIDER'S WORD OR NOTHING: `merged: true` or a `merged_at`, never inferred from a close.
 * A closed request that does not say it merged is `closed`, and a provider that is not GitHub has no such
 * object (a 404) — both read as "not known to be merged", so the caller keeps saying "once it merges".
 */
import type { Config } from '../../context/ConfigContext'

import { fetchObject, pullRequestName, type PublishStatusClaim, type ReadResult } from './builderPublishStatus'

export type ChangeRequestState = 'merged' | 'open' | 'closed' | 'unknown'

const PULL_REQUEST_API_VERSION = 'github.krateo.io/v2022-11-28'
const PULL_REQUEST_RESOURCE = 'pullrequests'

/** One read, as a state. Pure (unit-tested). */
export const changeRequestStateOf = (result: ReadResult): ChangeRequestState => {
  if (result.kind !== 'ok') { return 'unknown' }
  const status = (result.object as { status?: { merged?: unknown; merged_at?: unknown; state?: unknown } } | null)?.status
  if (!status) { return 'unknown' }
  if (status.merged === true || (typeof status.merged_at === 'string' && status.merged_at !== '')) { return 'merged' }
  if (status.state === 'open') { return 'open' }
  return status.state === 'closed' ? 'closed' : 'unknown'
}

/** Read the publish's change request. Read-only, never throws. */
export const readChangeRequestState = async (
  config: Config | undefined,
  claim: Pick<PublishStatusClaim, 'namespace' | 'publishName'>,
): Promise<ChangeRequestState> => {
  const base = config?.api?.SNOWPLOW_API_BASE_URL
  if (!base) { return 'unknown' }
  return changeRequestStateOf(await fetchObject(base, {
    apiVersion: PULL_REQUEST_API_VERSION,
    name: pullRequestName(claim.publishName),
    namespace: claim.namespace,
    resource: PULL_REQUEST_RESOURCE,
  }))
}
