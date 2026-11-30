/**
 * The portal's resource-detail route is `/resources/{namespace}/{group}/{version}/{plural}/{name}`.
 * The core API group has no name in an apiVersion (`v1`), and an empty segment collapses in the
 * URL, so the route spells it `core`. Cluster-scoped objects use `cluster` as the namespace.
 */
export const CORE_GROUP_SEGMENT = 'core'
export const CLUSTER_NAMESPACE_SEGMENT = 'cluster'

export function resourceDetailUrl(
  apiVersion: string,
  plural: string,
  name: string,
  namespace?: string,
): string {
  const idx = apiVersion.indexOf('/')
  const group = idx === -1 ? CORE_GROUP_SEGMENT : apiVersion.slice(0, idx)
  const version = idx === -1 ? apiVersion : apiVersion.slice(idx + 1)
  return `/resources/${namespace || CLUSTER_NAMESPACE_SEGMENT}/${group}/${version}/${plural}/${name}`
}
