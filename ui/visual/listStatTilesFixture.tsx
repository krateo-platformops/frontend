import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-stat-tiles`: a Listy statistic strip in the quiet look (eyebrow titles, dividers between the tiles, compact
 * numbers, a link inside a caption) above the same strip with none of it (the control).
 */
const items = [
  { alertsHref: '/alerts', title: 'Open incidents', value: 47 },
  { alertsHref: '/alerts?range=7d', title: 'Opened this week', value: 12 },
  { alertsHref: '/alerts', title: 'Analyzing', value: 0 },
]

const base = { primaryText: '{title}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: 'from {alerts}' }
const links = [{ href: '{alertsHref}', label: 'alerts', token: 'alerts' }]

export const listStatTiles = () => (
  <>
    <div data-testid='quiet' style={{ marginBottom: 24 }}>
      <ListView
        itemTemplate={{ ...base, subPrimaryTextLinks: links, tileDividers: true, tileSize: 'compact', tileTitleVariant: 'eyebrow', tileVariant: 'borderless' } as never}
        items={items}
        rowKey='quiet'
      />
    </div>
    <div data-testid='plain'>
      <ListView itemTemplate={{ ...base, subPrimaryText: 'from alerts' } as never} items={items} rowKey='plain' />
    </div>
  </>
)

export const fixtures: Fixtures = { 'list-stat-tiles': listStatTiles }
