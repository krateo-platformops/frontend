import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/** `?fixture=table-keyed-time`: cells whose message carries a `{moment:<ISO>}` token, in a string cell, a tag cell and a second line. */
export const tableKeyedTime = () => (
  <Table
    resourcesRefs={{ items: [] }}
    uid='fixture-keyed-time'
    widget={{} as never}
    widgetData={{
      allowedResources: [],
      columns: [{ title: 'Status', valueKey: 'status' }, { title: 'Check', valueKey: 'check' }],
      dataSource: [[
        { kind: 'jsonSchemaType', stringValue: 'No · maintenance: nightly-scale-down, suppressed until {moment:2026-12-19T04:00:00Z}', type: 'string', valueKey: 'status' },
        { color: 'green', kind: 'tag', secondaryText: 'next {moment:2026-12-20T04:00:00Z}', stringValue: 'OK', valueKey: 'check' },
      ]],
    } as unknown as TableWidgetData}
  />
)

export const fixtures: Fixtures = { 'table-keyed-time': tableKeyedTime }
