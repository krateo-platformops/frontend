import { Space } from 'antd'

import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-stat-strip`: the dashboard's stats strip (a List with `rowVariant: statistic`) as
 * the dashboard sends it, at a width where one title wraps and at one where the strip reflows to
 * two rows. listStatStrip.spec.ts checks every number in a row of tiles starts on one line.
 */
const statTiles = [
  { caption: '12 alerts', title: 'Open incidents', value: '52' },
  { caption: 'of 33', title: 'Alerts firing', value: '0' },
  { caption: 'of 91', title: 'Compositions not Ready', value: '0' },
  { caption: 'of 11 agents', title: 'Agent gateway gaps', value: '0' },
  { caption: 'review proposals', title: 'Waiting for a decision', value: '158' },
]
const statStrip = (testId: string, width: number) => (
  <div data-testid={testId} style={{ width }}>
    <ListView itemTemplate={{ primaryText: '{title}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: '{caption}' }} items={statTiles} rowKey='title' />
  </div>
)
export const listStatStrip = () => (
  <Space orientation='vertical' size='large'>
    {statStrip('one-row', 860)}
    {statStrip('reflowed', 520)}
  </Space>
)

export const fixtures: Fixtures = {
  'list-stat-strip': listStatStrip,
}
