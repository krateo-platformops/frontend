import AlertWidget from '../src/widgets/Alert/Alert'

import type { Fixtures } from './harness'

/**
 * `?fixture=alert-compact&width=<n>`: three compact alerts in a column of the given width, one per case the row has to settle:
 * a short description (it follows the title on the same line), a long one (it wraps under the title) and a closable one.
 * alertCompact.spec.ts measures where each description sits relative to its title.
 */
const alertOf = (id: string, widgetData: Record<string, unknown>) => (
  <div data-testid={id} key={id}>
    <AlertWidget resourcesRefs={{ items: [] }} uid={id} widget={{} as never} widgetData={{ allowedResources: [], compact: true, showIcon: true, ...widgetData } as never} />
  </div>
)

export const fixtures: Fixtures = {
  'alert-compact': (params) => (
    <div style={{ display: 'grid', gap: 8, width: Number(params.get('width') ?? 800) }}>
      {alertOf('short', { description: 'Rolled back.', title: 'Deploy failed', type: 'error' })}
      {alertOf('long', { description: 'The migration has been waiting on the same lock for more than an hour and nothing else will move until it is released by hand.', title: 'Upgrade is stuck', type: 'warning' })}
      {alertOf('longtitle', { title: 'Registry outage: new compositions cannot pull chart', type: 'error' })}
      {alertOf('fold', { rows: ['alpha', 'beta'], rowsFold: { label: 'Show 2 fields' }, title: 'Parts need attention', type: 'warning' })}
      {alertOf('closable', { closable: true, description: 'Applies to everyone on the platform.', title: 'Maintenance on Friday', type: 'info' })}
    </div>
  ),
}
