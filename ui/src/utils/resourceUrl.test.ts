import { describe, expect, it } from 'vitest'

import { resourceDetailUrl } from './resourceUrl'

describe('resourceDetailUrl', () => {
  it('spells the core group as "core"', () => {
    expect(resourceDetailUrl('v1', 'pods', 'p-0', 'krateo-system')).toBe('/resources/krateo-system/core/v1/pods/p-0')
  })
  it('keeps a grouped kind as is', () => {
    expect(resourceDetailUrl('apps/v1', 'deployments', 'web', 'ns1')).toBe('/resources/ns1/apps/v1/deployments/web')
  })
  it('uses "cluster" for a cluster-scoped kind', () => {
    expect(resourceDetailUrl('rbac.authorization.k8s.io/v1', 'clusterroles', 'r')).toBe('/resources/cluster/rbac.authorization.k8s.io/v1/clusterroles/r')
    expect(resourceDetailUrl('v1', 'nodes', 'n1')).toBe('/resources/cluster/core/v1/nodes/n1')
  })
})
