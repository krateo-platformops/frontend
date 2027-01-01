import { ListView } from '../src/widgets/List/ListView'
import Table, { type TableWidgetData } from '../src/widgets/Table/Table'

import type { Fixtures } from './harness'

/**
 * `?fixture=table-header-words`: a table that shrinks to its box, with short values under one-word headers (the longest word decides the
 * column's width). `?fixture=stat-arrow`: tiles that lead somewhere, one title long enough for two lines, with and without an icon.
 * headerAndArrow.spec.ts measures both.
 */
const titles = { kind: 'Tipo', priority: 'Priorità', state: 'Stato', subject: 'Oggetto', updated: 'Aggiornata' }
const values = { kind: 'Bug', priority: 'Alta', state: 'Nuova', subject: 'Backup job fails every night on the reporting cluster', updated: '3 giorni' }

const headerWords = () => (
  <div data-testid='table' style={{ width: 620 }}>
    <Table
      resourcesRefs={{ items: [] }}
      uid='fixture-header-words'
      widget={{} as never}
      widgetData={{
        columns: Object.entries(titles).map(([valueKey, title]) => ({ title, valueKey })),
        // The status is a tag, as in a real list: with one sized column the table gives every other column its own least width.
        dataSource: [Object.entries(values).map(([valueKey, stringValue]) => (valueKey === 'state' ? { color: 'blue', kind: 'tag', stringValue, valueKey } : { kind: 'jsonSchemaType', stringValue, type: 'string', valueKey }))],
        fitContent: true,
        size: 'small',
      } as unknown as TableWidgetData}
    />
  </div>
)

const tiles = [
  { route: '/a', title: 'Attive', value: '2' },
  { route: '/b', title: 'In attesa nel service desk', value: '1' },
  { icon: 'fa-check', route: '/c', title: 'In attesa nel service desk', value: '1' },
  { title: 'Inviate', value: '2' },
]
const statArrow = () => (
  <div data-testid='tiles' style={{ width: 760 }}>
    <ListView itemTemplate={{ icon: '{icon}', navigateTo: '{route}', primaryText: '{title}', rowVariant: 'statistic', secondaryText: '{value}' }} items={tiles} rowKey='route' />
  </div>
)

export const fixtures: Fixtures = { 'stat-arrow': statArrow, 'table-header-words': headerWords }
