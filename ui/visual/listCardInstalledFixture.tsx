import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/** `?fixture=list-card-installed`: catalog cards with the installed and offered version line (an updatable one, a current one, a not installed one). */
const items = [
  { installedVersion: '1.3.0', name: 'storefront', version: '1.4.0' },
  { installedVersion: '1.4.0', name: 'checkout', version: '1.4.0' },
  { name: 'search', version: '0.9.2' },
]

export const listCardInstalled = () => (
  <ListView
    grid={{ column: 3, gutter: 16 }}
    itemTemplate={{ cardInstalled: { latest: '{version}', version: '{installedVersion}' }, primaryText: '{name}', rowVariant: 'card', subPrimaryText: '{version}' } as never}
    items={items}
    rowKey='installed'
  />
)

export const fixtures: Fixtures = { 'list-card-installed': listCardInstalled }
