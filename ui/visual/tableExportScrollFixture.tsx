import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-export-scroll&width=<n>[&resizable=1]`: an exportable Table wider than its box (a long text column, tags and a numeric column), once plain and
 * once with a row-actions column. tableExportScroll.spec.ts scrolls it sideways and checks the download control stays on screen.
 */
const text = (valueKey: string, stringValue: string) => ({ kind: 'jsonSchemaType', stringValue, type: 'string', valueKey })
const words = {
  en: { blueprint: 'Blueprint', coverage: 'Coverage', created: 'Created', name: 'Name', namespace: 'Namespace', ready: 'Ready', state: 'State', unready: 'Not ready', when: 'days ago' },
  it: { blueprint: 'Blueprint', coverage: 'Copertura', created: 'Creato', name: 'Nome', namespace: 'Namespace', ready: 'Pronto', state: 'Stato', unready: 'Non pronto', when: 'giorni fa' },
}
const rowsOf = (wording: typeof words.en) => ['checkout-prod', 'ledger-prod', 'fireworks-eu'].map((name, index) => [
  text('name', name),
  text('namespace', 'krateo-system'),
  text('blueprint', `payments-api-${index}.example.com`),
  { color: index ? 'green' : 'orange', kind: 'tag', stringValue: index ? wording.ready : wording.unready, valueKey: 'state' },
  { kind: 'jsonSchemaType', numberValue: 40 + index * 25, type: 'number', valueKey: 'coverage' },
  text('created', `${index + 2} ${wording.when}`),
])
const columnsOf = (wording: typeof words.en) => [
  { minWidth: 300, title: wording.name, valueKey: 'name' },
  { minWidth: 260, title: wording.namespace, valueKey: 'namespace' },
  { minWidth: 360, title: wording.blueprint, valueKey: 'blueprint' },
  { title: wording.state, valueKey: 'state' },
  { title: wording.coverage, valueKey: 'coverage' },
  { minWidth: 240, title: wording.created, valueKey: 'created' },
]
const exportRequestFor = (query: string) => ({ extras: null, url: `http://127.0.0.1:9/export?${query}` })

const table = (testId: string, lang: 'en' | 'it', extra: Partial<TableWidgetData>) => (
  <div data-testid={testId} style={{ marginBottom: 24 }}>
    <Table
      exportRequestFor={exportRequestFor}
      resourcesRefs={{ items: [] }}
      uid={testId}
      widget={{} as never}
      widgetData={{ allowedResources: [], columns: columnsOf(words[lang]), dataSource: rowsOf(words[lang]), resizableColumns: false, ...extra } as unknown as TableWidgetData}
    />
  </div>
)

export const tableExportScroll = (width: number, lang: 'en' | 'it' = 'en', resizable = false) => (
  <div style={{ width }}>
    {table('plain', lang, { resizableColumns: resizable })}
    {table('with-actions', lang, { actions: { navigate: [{ id: 'open', path: '/x', type: 'navigate' }] }, resizableColumns: resizable, rowActions: [{ actionId: 'open', label: 'Open' }] } as never)}
  </div>
)

export const fixtures: Fixtures = {
  'table-export-scroll': (params) => tableExportScroll(Number(params.get('width') ?? 600), params.get('lang') === 'it' ? 'it' : 'en', params.has('resizable')),
}
