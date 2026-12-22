import { Space } from 'antd'

import { IconTile } from '../src/components/IconTile'
import { ListView } from '../src/widgets/List/ListView'

import { type Fixtures } from './harness'

/**
 * `?fixture=icon-tile`: the portal's card row with its icon tile (an alert's warning tint, an incident's info tint) and, beside it,
 * the tile a sign-in result or a page that is not there draws. iconTile.spec.ts measures that the one is twice the other and that
 * they share the tint, the radius and the absence of a border; the picture of the two together is the comparison.
 */
const row = (color: string) => ({ color, desc: 'Registry pull failing for 12 minutes', icon: 'fa-triangle-exclamation', name: 'Image pull failing' })
const card = (testId: string, color: string) => (
  <div data-testid={testId} style={{ width: 420 }}>
    <ListView
      itemTemplate={{ color: '{color}', description: '{desc}', icon: '{icon}', iconVariant: 'tile', primaryText: '{name}', rowVariant: 'card' }}
      items={[row(color)]}
      rowKey='name'
    />
  </div>
)

export const fixtures: Fixtures = {
  'icon-tile': () => (
    <Space align='center' size='large' wrap>
      {card('row-warning', 'warning')}
      <span data-testid='page-warning'><IconTile color='warning' icon={['fas', 'clock-rotate-left']} size='large' /></span>
      {card('row-info', 'info')}
      <span data-testid='page-info'><IconTile color='info' icon={['fas', 'mobile-screen-button']} size='large' /></span>
    </Space>
  ),
}
