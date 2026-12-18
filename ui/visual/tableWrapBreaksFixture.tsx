import Table from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-wrap-breaks&width=<n>`: a Users-like table (name, a `wrap` email column, role) at a phone's width. tableWrapBreaks.spec.ts reads
 * where each email breaks: after the "@" and the domain's dots, not inside a word.
 */
const people = [
  ['Jane Doe', 'Jane.Doe@example.com', 'Admin'],
  ['Marco Rossi', 'marco.rossi@platform.example.org', 'Developer'],
  ['Li Wei', 'li@example.com', 'Viewer'],
]

const dataSource = people.map(([name, email, role]) => [
  { kind: 'jsonSchemaType', stringValue: name, type: 'string', valueKey: 'name' },
  { kind: 'jsonSchemaType', stringValue: email, type: 'string', valueKey: 'email' },
  { kind: 'jsonSchemaType', stringValue: role, type: 'string', valueKey: 'role' },
])

export const tableWrapBreaks = (width: number) => (
  <div data-testid='table' style={{ width }}>
    <Table
      resourcesRefs={{ items: [] }}
      uid='users'
      widget={{} as never}
      widgetData={{
        columns: [{ title: 'Name', valueKey: 'name', wrap: true }, { title: 'Email', valueKey: 'email', wrap: true }, { title: 'Role', valueKey: 'role' }],
        dataSource,
        fitContent: true,
        resizableColumns: false,
      } as never}
    />
  </div>
)

export const fixtures: Fixtures = { 'table-wrap-breaks': (params) => tableWrapBreaks(Number(params.get('width') ?? 390)) }
