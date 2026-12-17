import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-bar-ellipsis`: a Listy of plain bar rows with `ellipsis: true` and one name of 40+ characters, in a
 * card of the given width (`?cardwidth=`, 340 by default; listBarEllipsis.spec.ts). The names must truncate and the bars' count labels stay inside.
 */
export const listBarEllipsis = (cardWidth: number) => (
  <div data-testid='bars-card' style={{ width: cardWidth }}>
    <ListView
      itemTemplate={{ bar: { color: { value: 'green' }, label: '{count}', percent: '{pct}' }, ellipsis: true, primaryText: '{name}' }}
      items={[
        { count: '10', name: 'system:serviceaccount:krateo-system:snowplow', pct: 80 },
        { count: '4', name: 'ada@example.com', pct: 30 },
        { count: '2', name: 'a-very-long-user-name-that-keeps-going-and-going-for-more-than-forty-chars', pct: 15 },
      ]}
      rowKey='bars'
    />
  </div>
)

export const fixtures: Fixtures = {
  'list-bar-ellipsis': (params) => listBarEllipsis(Number(params.get('cardwidth') ?? 340)),
}
