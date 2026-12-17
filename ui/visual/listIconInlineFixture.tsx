import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-icon-inline&width=<n>&variant=<inline|avatar>`: a two-row status list, one green check and one red cross, each before a
 * sentence long enough to wrap at a phone's width. listIconInline.spec.ts measures that the glyph stands on the sentence's first line.
 */
const items = [
  { colour: 'green', glyph: 'fa-check', name: 'The blueprint renders with the values the form offers and nothing else in the cluster has to be there first.' },
  { colour: 'red', glyph: 'fa-xmark', name: 'The chart pins an image by its tag, not by its digest, so the build cannot be reproduced.' },
]

export const listIconInline = (width: number, variant: 'avatar' | 'inline') => (
  <div data-testid='list' style={{ width }}>
    <ListView
      itemTemplate={{ color: { value: '{colour}' }, icon: '{glyph}', iconVariant: variant, primaryText: '{name}', primaryTextStrong: variant === 'inline' ? false : undefined }}
      items={items}
      rowKey='inline'
    />
  </div>
)

export const fixtures: Fixtures = {
  'list-icon-inline': (params) => listIconInline(Number(params.get('width') ?? 1240), params.get('variant') === 'avatar' ? 'avatar' : 'inline'),
}
