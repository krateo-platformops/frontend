import CardWidget from '../src/widgets/Card/Card'
import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=borderless-frame`: a Listy statistic tile with `tileVariant: borderless`, the same tile outlined (the control), and a Card
 * widget with `variant: borderless`. borderlessFrame.spec.ts reads the frame each one draws.
 */
const tile = (testId: string, tileVariant: 'borderless' | 'outlined') => (
  <div data-testid={testId} style={{ marginBottom: 16, width: 240 }}>
    <ListView itemTemplate={{ primaryText: 'Open', rowVariant: 'statistic', secondaryText: '12', tileVariant } as never} items={[{ k: 1 }]} rowKey='k' />
  </div>
)

export const borderlessFrame = () => (
  <>
    {tile('tile', 'borderless')}
    {tile('outlined', 'outlined')}
    <div data-testid='card' style={{ width: 240 }}>
      <CardWidget resourcesRefs={{ items: [] }} uid='card' widget={{} as never} widgetData={{ allowedResources: [], items: [], title: 'Host', variant: 'borderless' } as never} />
    </div>
  </>
)

export const fixtures: Fixtures = { 'borderless-frame': borderlessFrame }
