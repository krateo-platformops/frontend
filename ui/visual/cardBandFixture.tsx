import CardWidget from '../src/widgets/Card/Card'

import type { Fixtures } from './harness'

/**
 * `?fixture=card-band&width=<n>`: a Card whose body is one child widget (a List as rows, a List as cards, a Table), served by the spec's
 * mock under the ref `child`. cardBand.spec.ts measures the space under the last entry.
 */
export const cardBand = (width: number) => (
  <div data-testid='card' style={{ width }}>
    <CardWidget
      resourcesRefs={{ items: [{ allowed: true, apiVersion: 'widgets.templates.krateo.io/v1beta1', id: 'child', name: 'child', namespace: 'krateo-system', path: '/call?resource=widgets&name=child', resource: 'widgets', verb: 'GET' }] } as never}
      uid='band'
      widget={{} as never}
      widgetData={{ allowedResources: ['widgets'], items: [{ resourceRefId: 'child' }], title: 'Recent changes' }}
    />
  </div>
)

export const fixtures: Fixtures = {
  'card-band': (params) => cardBand(Number(params.get('width') ?? 1240)),
}
