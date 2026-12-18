import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-cell-tooltip`: the trace page's spans table, whose red status tag carries the
 * span's OTel StatusMessage as its cell `tooltip`. tableCellTooltip.spec.ts Tabs to the tag and
 * photographs it with its tooltip open.
 */
const spansTable = {
  allowedResources: [],
  columns: [
    { title: 'Span', valueKey: 'span' },
    { title: 'Duration', valueKey: 'duration' },
    { title: 'Status', valueKey: 'status' },
  ],
  dataSource: [
    [
      { kind: 'jsonSchemaType', stringValue: 'snowplow /call', type: 'string', valueKey: 'span' },
      { kind: 'jsonSchemaType', stringValue: '30.0 s', type: 'string', valueKey: 'duration' },
      { color: 'red', kind: 'tag', stringValue: '500 · error', tooltip: 'dial tcp 10.40.4.184:8081: i/o timeout', valueKey: 'status' },
    ],
    [
      { kind: 'jsonSchemaType', stringValue: 'restaction resolve', type: 'string', valueKey: 'span' },
      { kind: 'jsonSchemaType', stringValue: '12 ms', type: 'string', valueKey: 'duration' },
      { color: 'green', kind: 'tag', stringValue: '200 · ok', valueKey: 'status' },
    ],
  ],
} as TableWidgetData

export const tableCellTooltip = () => <Table resourcesRefs={{ items: [] }} uid='fixture' widget={{} as never} widgetData={spansTable} />

export const fixtures: Fixtures = {
  'table-cell-tooltip': tableCellTooltip,
}
