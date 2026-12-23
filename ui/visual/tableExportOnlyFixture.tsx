import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-export-only&width=<n>`: an exportable, read-only Table of facts, shaped like a settings panel: two wrapping columns, the value
 * one moving under the first on a phone (`stackBelow`), and a "How to change" row action that no row shows (each row's link is absent), so the
 * last column holds nothing but the download control. tableExportOnly.spec.ts measures that column and the text beside it.
 */
const text = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const rows = [
  ['Session length', 'The access lasts 24 hours'],
  ['Sign-in page · Logo', 'Acme mark (cdn.acme.example/brand/logo.svg) shown above the form on every sign-in screen of the installation'],
  ['Sign-in page · Title', 'Build and run your services, the way your own teams do it, from one place'],
].map(([setting, value]) => [text('setting', setting), text('value', value), text('howUrl', ''), text('hasHow', 'false')])

export const fixtures: Fixtures = {
  'table-export-only': (params) => (
    <div data-testid='box' style={{ width: Number(params.get('width') ?? 390) }}>
      <Table
        exportRequestFor={(query: string) => ({ extras: null, url: `http://127.0.0.1:9/export?${query}` })}
        resourcesRefs={{ items: [] }}
        uid='fixture-export-only'
        widget={{} as never}
        widgetData={{
          actions: { navigate: [{ id: 'how-to-change', pathValueKey: 'howUrl', type: 'navigate' }] },
          allowedResources: [],
          columns: [
            { minWidth: 200, title: 'Setting', valueKey: 'setting', wrap: true },
            { minWidth: 240, stackBelow: 600, title: 'Value', valueKey: 'value', wrap: true },
          ],
          dataSource: rows,
          fitContent: true,
          rowActions: [{ actionId: 'how-to-change', inline: true, label: 'How to change', visibleWhenKey: 'hasHow' }],
        } as unknown as TableWidgetData}
      />
    </div>
  ),
}
