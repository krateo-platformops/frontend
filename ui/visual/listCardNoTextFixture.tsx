import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-card-no-text`: card grids with a header, as the portal's first-visit "Blueprints you can use" is.
 *   mixed    cards with a description of one line, two lines and none: equal heights in the row, the footer at the bottom;
 *   no-text  cards none of which has text: the row is as low as its content (no blank band for a description);
 * Both have a `header` over the grid: the first row of cards keeps the gap the cards have between each other.
 * listCardNoText.spec.ts measures all of it.
 */
const itemTemplate = { description: '{desc}', primaryText: '{name}', rowVariant: 'card', subSecondaryText: '{ref}' } as never
const grid = { column: 3, gutter: 16, xs: 1 } as never
const list = (testId: string, items: Array<Record<string, string>>) => (
  <div data-testid={testId} style={{ marginBottom: 24 }}>
    <ListView grid={grid} header='Blueprints you can use' itemTemplate={itemTemplate} items={items} rowKey='name' />
  </div>
)

export const listCardNoText = () => (
  <>
    {list('mixed', [
      { desc: 'A web service with a database', name: 'web-app', ref: 'WebApp · 0.3.0' },
      { desc: 'A static site served from a CDN, with a certificate that renews itself and a cache that is purged on every release.', name: 'static-site', ref: 'StaticSite · 0.3.0' },
      { desc: '', name: 'queue-worker', ref: 'QueueWorker · 0.3.0' },
    ])}
    {list('no-text', [
      { desc: '', name: 'web-app', ref: 'WebApp · 0.3.0' },
      { desc: '', name: 'static-site', ref: 'StaticSite · 0.3.0' },
      { desc: '', name: 'queue-worker', ref: 'QueueWorker · 0.3.0' },
    ])}
  </>
)

export const fixtures: Fixtures = {
  'list-card-no-text': listCardNoText,
}
