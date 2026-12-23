import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-export-only&width=<n>`: an exportable Table with no row actions, whose value column moves under the first one on a phone
 * (`stackBelow`), so its last column holds nothing but the download control. tableExportOnly.spec.ts measures that column.
 */
const text = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const rows = [
  ['Session length', 'The access lasts 24 hours'],
  ['Sign-in page · Logo', 'Acme mark (cdn.acme.example/brand/logo.svg)'],
  ['Sign-in page · Title', 'Build and run your services'],
].map(([setting, value]) => [text('setting', setting), text('value', value)])

export const fixtures: Fixtures = {
  'table-export-only': (params) => (
    <div data-testid='box' style={{ width: Number(params.get('width') ?? 390) }}>
      <Table
        exportRequestFor={(query: string) => ({ extras: null, url: `http://127.0.0.1:9/export?${query}` })}
        resourcesRefs={{ items: [] }}
        uid='fixture-export-only'
        widget={{} as never}
        widgetData={{
          allowedResources: [],
          columns: [
            { title: 'Setting', valueKey: 'setting' },
            { stackBelow: 600, title: 'Value', valueKey: 'value' },
          ],
          dataSource: rows,
          resizableColumns: false,
        } as unknown as TableWidgetData}
      />
    </div>
  ),
}
