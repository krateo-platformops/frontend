import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-secondary`: cells with a coloured second text, a tag beside a value, a tag with the time its check ran (the time
 * is written by the browser from an RFC 3339 token), and a column that opts out of sorting.
 */
const rows = [
  [
    { kind: 'jsonSchemaType', secondaryColor: 'red', secondaryText: 'required', stringValue: 'replicas', type: 'string', valueKey: 'setting' },
    { color: 'green', kind: 'tag', secondaryText: '{moment:2026-12-14T04:30:00Z}', secondaryVariant: 'inline', stringValue: 'OK', valueKey: 'check' },
    { kind: 'jsonSchemaType', stringValue: 'set by the platform', type: 'string', valueKey: 'note' },
  ],
  [
    { kind: 'jsonSchemaType', secondaryColor: 'orange', secondaryText: 'changed', secondaryVariant: 'tag', stringValue: 'image', type: 'string', valueKey: 'setting' },
    { color: 'red', kind: 'tag', secondaryText: '{moment:2026-12-14T03:10:00Z}', secondaryVariant: 'inline', stringValue: 'Failed', valueKey: 'check' },
    { kind: 'jsonSchemaType', stringValue: 'pinned by tag', type: 'string', valueKey: 'note' },
  ],
]

export const tableSecondary = () => (
  <Table
    resourcesRefs={{ items: [] }}
    uid='fixture-table-secondary'
    widget={{} as never}
    widgetData={{
      allowedResources: [],
      columns: [
        { title: 'Setting', valueKey: 'setting' },
        { title: 'Check', valueKey: 'check' },
        { sortable: false, title: 'Note', valueKey: 'note' },
      ],
      dataSource: rows,
    } as unknown as TableWidgetData}
  />
)

export const fixtures: Fixtures = { 'table-secondary': tableSecondary }
