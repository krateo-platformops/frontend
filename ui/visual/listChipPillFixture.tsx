import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-chip-pill&active=<n>`: a filter row of chips with counts of one, two and three digits, the chip at index `active` selected
 * (the sliding pill behind it). listChipPill.spec.ts: the pill is exactly the selected chip's box, count included, and follows it when
 * the chip grows after the first measurement.
 */
const labels = [['All', 12], ['Open', 128], ['Fixed', 7], ['Tutti', 1024]] as const

export const listChipPill = (active: number) => (
  <div data-testid='chips'>
    <ListView
      itemTemplate={{ navigateTo: '/x/{label}', primaryText: '{label}', rowVariant: 'chip' } as never}
      items={labels.map(([label, count], index) => ({ active: index === active, count, label }))}
      rowKey='label'
    />
  </div>
)

export const fixtures: Fixtures = {
  'list-chip-pill': (params) => listChipPill(Number(params.get('active') ?? 0)),
}
