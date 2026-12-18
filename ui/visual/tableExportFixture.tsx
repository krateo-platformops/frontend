import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-export&width=<n>`: an exportable Table (its download control in the last column's header) in a column of the given width,
 * once plain and once with a row-actions column after the last data column. tableExport.spec.ts measures where the control sits.
 */
const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const rows = ['proposal-a', 'proposal-b', 'proposal-c'].map((name, index) => [cell('name', name), cell('state', index ? 'Accepted' : 'Pending'), cell('when', `2 days ago`)])
const columns = [{ title: 'Proposal', valueKey: 'name' }, { title: 'State', valueKey: 'state' }, { title: 'Proposed', valueKey: 'when' }]
const exportRequestFor = (query: string) => ({ extras: null, url: `http://127.0.0.1:9/export?${query}` })

const table = (testId: string, extra: Partial<TableWidgetData>) => (
  <div data-testid={testId} style={{ marginBottom: 24 }}>
    <Table
      exportRequestFor={exportRequestFor}
      resourcesRefs={{ items: [] }}
      uid={testId}
      widget={{} as never}
      widgetData={{ allowedResources: [], columns, dataSource: rows, ...extra } as unknown as TableWidgetData}
    />
  </div>
)

export const tableExport = (width: number) => (
  <div style={{ width }}>
    {table('plain', {})}
    {table('with-actions', { actions: { navigate: [{ id: 'open', path: '/x', type: 'navigate' }] }, rowActions: [{ actionId: 'open', label: 'Open' }] } as never)}
  </div>
)

export const fixtures: Fixtures = {
  'table-export': (params) => tableExport(Number(params.get('width') ?? 1240)),
}
