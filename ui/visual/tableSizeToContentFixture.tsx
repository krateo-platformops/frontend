import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-size-to-content&lang=en|it`: a Table whose columns all ask for `sizeToContent`, shaped like the Users table of
 * the Settings page: a plain-text column (Sign-in), a list of pills (Groups, a `conditions` cell, block-level and as wide as its
 * column), a time written as an age (Last sign-in, a block-level time element) and a header that is a sentence ("Access
 * permissions"), then a plain column that takes the rest. tableSizeToContent.spec.ts checks each column takes what its content needs, no more, and that the header is on one
 * line. The times are fixed (`2026-12-16T10:00:00Z`, hours before the viewer's `now`), so the words do not drift.
 */
const TEXT = {
  en: { access: 'Access permissions', groups: 'Groups', last: 'Last sign-in', name: 'Sign-in', note: 'Note' },
  it: { access: 'Permessi di accesso', groups: 'Gruppi', last: 'Ultimo accesso', name: 'Accesso', note: 'Nota' },
}

const pills = (names: string[]) => JSON.stringify(names.map((type) => ({ color: 'gray', status: 'True', type })))

const row = (name: string, groups: string[], last: string, access: string, note: string) => [
  { kind: 'jsonSchemaType', stringValue: name, type: 'string', valueKey: 'name' },
  { kind: 'conditions', stringValue: pills(groups), type: 'string', valueKey: 'groups' },
  { format: 'age', kind: 'jsonSchemaType', stringValue: last, type: 'string', valueKey: 'last' },
  { kind: 'jsonSchemaType', stringValue: access, type: 'string', valueKey: 'access' },
  { kind: 'jsonSchemaType', stringValue: note, type: 'string', valueKey: 'note' },
]

const tableSizeToContent = (params: URLSearchParams) => {
  const text = TEXT[params.get('lang') === 'it' ? 'it' : 'en']
  const data: unknown[][] = [
    row('maria.rossi', ['devs', 'platform-admins'], '2020-01-01T09:00:00Z', 'admin', 'Owns the platform'),
    row('luca.bianchi', ['devs'], '2020-03-01T09:00:00Z', 'read', 'Joined in March'),
    row('anna.verdi', ['viewers', 'devs', 'auditors'], '2020-06-01T09:00:00Z', 'write', 'Reviews the audits'),
  ]
  return (
    <div data-testid='table' style={{ width: '100%' }}>
      <Table
        resourcesRefs={{ items: [] }}
        uid='fixture-size-to-content'
        widget={{} as never}
        widgetData={{
          columns: [
            { sizeToContent: true, title: text.name, valueKey: 'name' },
            { sizeToContent: true, title: text.groups, valueKey: 'groups' },
            { sizeToContent: true, title: text.last, valueKey: 'last' },
            { sizeToContent: true, title: text.access, valueKey: 'access' },
            { title: text.note, valueKey: 'note' },
          ],
          dataSource: data,
          fitContent: true,
        } as unknown as TableWidgetData}
      />
    </div>
  )
}

export const fixtures: Fixtures = { 'table-size-to-content': tableSizeToContent }
export const followsLang = ['table-size-to-content']
