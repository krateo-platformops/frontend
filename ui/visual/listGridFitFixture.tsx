import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-grid-fit&count=<n>`: a three-column List of cards (one column on a phone) with n entries. listGridFit.spec.ts measures the
 * columns: never more than there are entries.
 */
const grid = { column: 3, gutter: 16, xs: 1 } as never
const itemTemplate = { description: '{note}', primaryText: '{name}', rowVariant: 'card' } as never

export const listGridFit = (count: number) => (
  <div data-testid='grid'>
    <ListView grid={grid} itemTemplate={itemTemplate} items={Array.from({ length: count }, (_, index) => ({ name: `entry-${index + 1}`, note: 'A line of text' }))} rowKey='name' />
  </div>
)

export const fixtures: Fixtures = {
  'list-grid-fit': (params) => listGridFit(Number(params.get('count') ?? 3)),
}
