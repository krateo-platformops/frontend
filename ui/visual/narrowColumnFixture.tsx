import Alert from '../src/widgets/Alert/Alert'
import Descriptions, { type DescriptionsWidgetData } from '../src/widgets/Descriptions/Descriptions'
import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import { buttonRef, type Fixtures } from './harness'

/**
 * The composition page's right column, 376px wide: an update notice with a button, and a label/value list. And a table whose
 * status column is plain coloured words. narrowColumn.spec.ts measures where the button and the labels sit and screenshots each.
 */
const column = (width: number, children: React.ReactNode) => (
  <div data-testid='column' style={{ width }}>{children}</div>
)

const alertOf = (placement?: 'below' | 'end') => (
  <Alert
    resourcesRefs={{ items: [buttonRef('update-now')] } as never}
    uid='alert'
    widget={{} as never}
    widgetData={{
      actions: [{ resourceRefId: 'update-now' }],
      ...(placement ? { actionsPlacement: placement } : {}),
      allowedResources: ['buttons'],
      description: 'Version 1.4.0 of this blueprint is out. Updating re-renders the composition with the new chart.',
      showIcon: true,
      title: 'A new version is available',
      type: 'info',
    } as never}
  />
)

const items = [{ label: 'Name', value: 'storefront' }, { label: 'Namespace', value: 'shop' }, { label: 'Blueprint', value: 'web-app 1.3.2' }, { label: 'Created', value: '14 Dec, 04:30' }]
const listOf = (extra: Record<string, unknown>) => (
  <Descriptions resourcesRefs={{ items: [] }} uid='list' widget={{} as never} widgetData={{ allowedResources: [], items, labelLayout: 'inline', variant: 'form', ...extra } as unknown as DescriptionsWidgetData} />
)

const status = (stringValue: string, color: string) => ({ color, kind: 'jsonSchemaType', stringValue, type: 'string', valueKey: 'status' })
const name = (stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey: 'name' })

export const fixtures: Fixtures = {
  'narrow-alert-actions': (params) => column(Number(params.get('width') ?? 376), alertOf((params.get('placement') ?? undefined) as 'below' | 'end' | undefined)),
  'narrow-descriptions-inline': (params) => column(Number(params.get('width') ?? 376), listOf({})),
  'table-status-words': () => (
    <Table
      resourcesRefs={{ items: [] }}
      uid='status'
      widget={{} as never}
      widgetData={{
        allowedResources: [],
        columns: [{ title: 'Name', valueKey: 'name' }, { title: 'Status', valueKey: 'status' }],
        dataSource: [
          [name('storefront'), status('Ready', 'success')],
          [name('checkout'), status('Degraded', 'warning')],
          [name('billing'), status('Failed', 'error')],
          [name('search'), status('Unknown', 'gray')],
        ],
      } as unknown as TableWidgetData}
    />
  ),
}
