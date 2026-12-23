import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-stat-grid&width=<n>`: statistic tiles inside an antd `grid` (the audit page's share tiles): one tile has no caption, one has
 * a caption that wraps onto two lines. listStatGrid.spec.ts measures that every tile is as high as the tallest tile of its row.
 */
const items = [
  { detail: '', title: 'Failed', value: 0 },
  { detail: '79% of the records', title: 'Unknown', value: 12 },
  { detail: 'written with no trace context, so they cannot be followed from one service to the next', title: 'Untraced', value: 4 },
  { detail: '3% of the records', title: 'Denied', value: 2 },
  { detail: '', title: 'Expired', value: 0 },
  { detail: '9% of the records', title: 'Approved', value: 31 },
]

export const fixtures: Fixtures = {
  'list-stat-grid': (params) => (
    <div data-testid='grid' style={{ width: Number(params.get('width') ?? 976) }}>
      <ListView
        grid={{ column: 3, gutter: 16, xs: 2, sm: 3 }}
        itemTemplate={{ primaryText: '{title}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: '{detail}' } as never}
        items={items}
        rowKey='stat-grid'
      />
    </div>
  ),
}
