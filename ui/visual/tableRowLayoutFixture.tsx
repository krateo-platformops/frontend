import type { WidgetActions } from '../src/types/Widget'
import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import { type Fixtures, params } from './harness'

/**
 * `?fixture=table-row-stack|table-row-inline&width=<n>`: a Table in a box of the given width, as a phone shows it.
 * - `table-row-stack`: `stackBelow` columns with one column that is NOT stacked (a normal case: the table is wider than the screen
 *   and scrolls sideways), so the stacked line must wrap inside what can be seen.
 * - `table-row-inline`: `rowActionsDisplay: buttons` with a main action and a quiet inline link, both with long labels, in a box too
 *   narrow for the buttons: they fold into the menu, and the row's name must not be cut off by the pinned column.
 * - `table-row-stack-pinned`: the same with a pinned actions column (a kebab) and the longest texts: a value with no space in it, and several
 *   facts that together are wider than the cell.
 * tableRowLayout.spec.ts measures all three.
 */
const width = Number(params.get('width') ?? 390)
const actions = { navigate: [{ id: 'open', path: '/x', type: 'navigate' }, { id: 'rename', path: '/y', type: 'navigate' }] } as unknown as WidgetActions

const cell = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const row = (name: string, ns: string, status: string, version: string, updated: string) => [
  cell('name', name),
  cell('ns', ns),
  { color: status === 'Ready' ? 'green' : 'red', kind: 'tag', stringValue: status, valueKey: 'status' },
  cell('version', version),
  cell('updated', updated),
]
const rows = [
  row('storefront', 'team-checkout', 'Ready', '1.3.2', '14 Dec, 04:30'),
  row('payments-api-eu-west-1-blue', 'krateo-system', 'ReconcileError', '2.0.1', '14 Dec, 03:10'),
  row('billing', 'team-finance', 'Ready', '4.1.2', '13 Dec, 18:42'),
]

const longRows = [
  [cell('name', '4f0c9a17-2b6e-4c1d-9e55-0a1f3c8d7b42'), cell('client', 'Nome (come inviato): OpenClaw MCP'), cell('callback', '127.0.0.1:53682'), cell('scope', 'mcp,offline_access,openid,profile,email,roles,groups,web-origins')],
  [cell('name', '7a1d3e55-9c02-4b8f-a6d1-2e0b5c4f9a10'), cell('client', 'Cursor MCP'), cell('callback', '127.0.0.1:53690'), cell('scope', 'mcp,offline_access')],
]

export const fixtures: Fixtures = {
  'table-row-inline': () => (
    <div data-testid='box' style={{ width }}>
      <Table
        resourcesRefs={{ items: [] }}
        uid='fixture-row-inline'
        widget={{} as never}
        widgetData={{
          actions,
          allowedResources: [],
          columns: [{ title: 'Name', valueKey: 'name' }, { title: 'Namespace', valueKey: 'ns' }, { title: 'Status', valueKey: 'status' }],
          dataSource: rows,
          rowActions: [{ actionId: 'rename', label: 'Rename this composition' }, { actionId: 'open', inline: true, label: 'Open the whole audit record' }],
          rowActionsDisplay: 'buttons',
        } as unknown as TableWidgetData}
      />
    </div>
  ),
  'table-row-stack': () => (
    <div data-testid='box' style={{ width }}>
      <Table
        resourcesRefs={{ items: [] }}
        uid='fixture-row-stack'
        widget={{} as never}
        widgetData={{
          allowedResources: [],
          columns: [
            { title: 'Name', valueKey: 'name' },
            { stackBelow: 600, title: 'Namespace', valueKey: 'ns' },
            { title: 'Status', valueKey: 'status' },
            { stackBelow: 600, title: 'Version', valueKey: 'version' },
            { stackBelow: 600, title: 'Updated', valueKey: 'updated' },
          ],
          dataSource: rows,
        } as unknown as TableWidgetData}
      />
    </div>
  ),
  'table-row-stack-pinned': () => (
    <div data-testid='box' style={{ width }}>
      <Table
        resourcesRefs={{ items: [] }}
        uid='fixture-row-stack-pinned'
        widget={{} as never}
        widgetData={{
          actions,
          allowedResources: [],
          columns: [
            { title: 'Client ID', valueKey: 'name' },
            { stackBelow: 600, title: 'Nome', valueKey: 'client' },
            { stackBelow: 600, title: 'Callback', valueKey: 'callback' },
            { stackBelow: 600, title: 'Scope', valueKey: 'scope' },
          ],
          dataSource: longRows,
          rowActions: [{ actionId: 'open', label: 'Open' }, { actionId: 'rename', label: 'Rename' }],
        } as unknown as TableWidgetData}
      />
    </div>
  ),
}
