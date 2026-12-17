import CardWidget from '../src/widgets/Card/Card'

import type { Fixtures } from './harness'

const ref = (id: string, resource: string) => ({ allowed: true, apiVersion: 'widgets.templates.krateo.io/v1beta1', id, name: id, namespace: 'krateo-system', path: `/call?resource=${resource}&name=${id}`, resource, verb: 'GET' })

/**
 * `?fixture=card-header-only&width=<n>`: a Card whose header holds everything and that has no entry: a title, a status pill and, by
 * `extraRefId`, a Flex of buttons ("Open composition"), as the dashboard's first-composition card draws it when it is ready.
 * The Flex and its Button are served by the spec's mock. cardHeaderOnly.spec.ts measures that nothing is drawn under the header but
 * the card's own padding.
 */
export const cardHeaderOnly = (width: number) => (
  <div data-testid='card' style={{ width }}>
    <CardWidget
      resourcesRefs={{ items: [ref('actions', 'flexes')] } as never}
      uid='header-only'
      widget={{} as never}
      widgetData={{ allowedResources: ['flexes'], extra: 'Ready', extraRefId: 'actions', extraStatus: 'success', extraVariant: 'badge', items: [], title: 'billing · WebApp · team-a' }}
    />
  </div>
)

export const fixtures: Fixtures = {
  'card-header-only': (params) => cardHeaderOnly(Number(params.get('width') ?? 1240)),
}
