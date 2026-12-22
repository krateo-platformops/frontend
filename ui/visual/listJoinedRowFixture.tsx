import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-joined-row`: default Listy rows with `subPrimaryPlacement: inline` and a `trailingText` (a version beside the
 * namespace), above the same rows with neither (the control).
 */
const items = [
  { name: 'Cluster', namespace: 'platform', state: 'Met', version: '1.3.0' },
  { name: 'Gateway', namespace: 'edge', state: 'Pending', version: '2.0.1' },
]
const base = { primaryText: '{name}', subPrimaryText: '{state}', subSecondaryText: '{namespace}' }

export const listJoinedRow = () => (
  <>
    <div data-testid='joined' style={{ marginBottom: 24 }}>
      <ListView itemTemplate={{ ...base, subPrimaryPlacement: 'inline', trailingText: '{version}' } as never} items={items} rowKey='joined' />
    </div>
    <div data-testid='plain'>
      <ListView itemTemplate={base} items={items} rowKey='plain' />
    </div>
  </>
)

export const fixtures: Fixtures = { 'list-joined-row': listJoinedRow }
