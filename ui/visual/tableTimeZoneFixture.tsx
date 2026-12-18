import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-time-zone&colwidth=80`: a Table whose time column has `timeZoneToggle` and a fixed width. The
 * header must lay out at any width: the switch wraps under the title when the column is narrow. tableTimeZone.spec.ts
 * measures it from desktop widths down to a sliver.
 */
export const tableTimeZone = (columnWidth: number) => (
  <Table
    resourcesRefs={{ items: [] }}
    uid='fixture-time-zone'
    widget={{} as never}
    widgetData={{
      allowedResources: [],
      columns: [
        { title: 'Name', valueKey: 'name' },
        { timeZoneToggle: true, title: 'Time', valueKey: 'time', width: columnWidth },
      ],
      dataSource: [[
        { kind: 'jsonSchemaType', stringValue: 'payments-api', type: 'string', valueKey: 'name' },
        { format: 'moment', kind: 'jsonSchemaType', stringValue: '2026-10-06T23:35:04Z', type: 'string', valueKey: 'time' },
      ]],
      resizableColumns: false,
    } as unknown as TableWidgetData}
  />
)

export const fixtures: Fixtures = {
  'table-time-zone': (params) => tableTimeZone(Number(params.get('colwidth') ?? 200)),
}
