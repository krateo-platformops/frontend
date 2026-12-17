import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import { type Fixtures, params } from './harness'

/**
 * `?fixture=table-row-actions&display=menu|buttons|none&layout=normal|fit|virtual`: a Table with
 * `rowActions` (#700) in the real theme — a max-content table, a `fitContent` one, or one large
 * enough to virtualize. `display=none` is the same table without `rowActions`, the baseline its
 * rows are measured against. tableRowActions.spec.ts measures the actions column against its controls at
 * desktop and phone widths: the controls fit their cell, nothing overlaps, the header stays
 * screen-reader-only.
 */
const rowActionsDisplayParam = params.get('display')
const rowActionsDisplay = rowActionsDisplayParam === 'buttons' ? 'buttons' : 'menu'
const rowActionsLayout = params.get('layout') ?? 'normal'
const rowActionsRow = (index: number) => [
  { kind: 'jsonSchemaType', stringValue: `payments-api-${String(index).padStart(3, '0')}-eu-west-1-blue`, type: 'string', valueKey: 'name' },
  { kind: 'jsonSchemaType', stringValue: index % 2 ? 'team-checkout-production' : 'krateo-system', type: 'string', valueKey: 'ns' },
  { color: index % 3 ? 'green' : 'red', kind: 'tag', stringValue: index % 3 ? 'Ready' : 'ReconcileError', valueKey: 'status' },
  { kind: 'jsonSchemaType', numberValue: (index % 7) + 1, type: 'number', valueKey: 'replicas' },
  { kind: 'jsonSchemaType', stringValue: 'Pod scheduled on gke-krateo-pool-1 after a 30 s backoff', type: 'string', valueKey: 'message' },
]
const tableRowActions = () => (
  <Table
    resourcesRefs={{ items: [] }}
    uid='fixture-row-actions'
    widget={{} as never}
    widgetData={{
      // eslint-disable-next-line no-template-curly-in-string -- a navigate action's `${valueKey}` path
      actions: { navigate: [{ id: 'logs', path: '/compositions/${ns}/${name}/logs', type: 'navigate' }, { id: 'restart', path: '/compositions/${ns}/${name}/restart', type: 'navigate' }] },
      allowedResources: [],
      columns: [
        { title: 'Name', valueKey: 'name' },
        { title: 'Namespace', valueKey: 'ns' },
        { title: 'Status', valueKey: 'status' },
        { title: 'Replicas', valueKey: 'replicas' },
        { title: 'Message', valueKey: 'message' },
      ],
      dataSource: Array.from({ length: rowActionsLayout === 'virtual' ? 120 : 3 }, (_, index) => rowActionsRow(index)),
      fitContent: rowActionsLayout === 'fit',
      rowActions: rowActionsDisplayParam === 'none'
        ? undefined
        : [
          { actionId: 'logs', icon: 'fa-file-lines', label: 'Logs' },
          { actionId: 'restart', danger: true, icon: 'fa-rotate-right', label: 'Restart' },
        ],
      rowActionsDisplay,
      rowNavigateTo: '/compositions/{ns}/{name}',
    } as unknown as TableWidgetData}
  />
)

/**
 * `?fixture=table-virtual-alignment&box=1209&rows=116[&uid=…]`: a VIRTUAL Table shaped like the
 * open-proposals table that showed the defect — nine columns, most with a `minWidth`, two of tags,
 * one of condition pills, `fitContent`, small — in a box narrower than the columns ask for.
 * tableVirtualAlignment.spec.ts checks every header th starts where its body cells do, before and
 * after a column resize.
 */
const alignmentBox = Number(params.get('box') ?? 0) || 1209
const alignmentRows = Number(params.get('rows') ?? 0) || 116
const alignmentRow = (index: number) => [
  { kind: 'jsonSchemaType', stringValue: `Raise the memory limit of payments-api-${index} so it stops restarting under load`, type: 'string', valueKey: 'title' },
  { kind: 'jsonSchemaType', stringValue: `Deployment team-checkout/payments-api-${index}`, type: 'string', valueKey: 'subject' },
  { color: 'gray', kind: 'tag', stringValue: index % 2 ? 'yaml' : 'markdown', valueKey: 'kind' },
  { kind: 'jsonSchemaType', stringValue: 'Pods, events, container metrics', type: 'string', valueKey: 'sources' },
  { kind: 'conditions', stringValue: JSON.stringify([{ color: 'gray', status: 'True', type: 'Kind n/a' }]), valueKey: 'checks' },
  { color: index % 3 ? 'blue' : 'green', kind: 'tag', stringValue: index % 3 ? 'Open' : 'Ready', valueKey: 'phase' },
  { kind: 'jsonSchemaType', stringValue: index % 4 ? '-' : 'Yes', type: 'string', valueKey: 'superseded' },
  { kind: 'jsonSchemaType', stringValue: '3 hours ago', type: 'string', valueKey: 'created' },
  { kind: 'jsonSchemaType', stringValue: `apps/v1 Deployment team-checkout/payments-api-${index}`, type: 'string', valueKey: 'target' },
]
const tableVirtualAlignment = () => (
  <div data-testid='alignment-box' style={{ width: alignmentBox }}>
    <Table
      resourcesRefs={{ items: [] }}
      uid={params.get('uid') ?? 'fixture-virtual-alignment'}
      widget={{} as never}
      widgetData={{
        allowedResources: [],
        bordered: false,
        columns: [
          { minWidth: 300, title: 'Proposal', valueKey: 'title' },
          { minWidth: 180, title: 'Subject', valueKey: 'subject' },
          { title: 'Kind', valueKey: 'kind' },
          { minWidth: 150, title: 'Evidence sources', valueKey: 'sources' },
          { minWidth: 150, title: 'Checks', valueKey: 'checks' },
          { title: 'Status', valueKey: 'phase' },
          { title: 'Superseded', valueKey: 'superseded' },
          { minWidth: 110, title: 'Proposed', valueKey: 'created' },
          { minWidth: 180, title: 'Proposed target', valueKey: 'target' },
        ],
        dataSource: Array.from({ length: alignmentRows }, (_, index) => alignmentRow(index)),
        fitContent: true,
        size: 'small',
      } as unknown as TableWidgetData}
    />
  </div>
)

export const fixtures: Fixtures = {
  'table-row-actions': tableRowActions,
  'table-virtual-alignment': tableVirtualAlignment,
}
