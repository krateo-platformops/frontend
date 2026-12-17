import RowWidget from '../src/widgets/Row/Row'

import type { Fixtures } from './harness'

/**
 * `?fixture=row-trail`: a Row of two columns, each a child widget served by the spec's mock under the ref `child`, then a marker line.
 * rowTrail.spec.ts measures the space the Row leaves under its columns.
 */
const ref = (id: string) => ({ allowed: true, apiVersion: 'widgets.templates.krateo.io/v1beta1', id, name: id, namespace: 'krateo-system', path: `/call?resource=widgets&name=${id}`, resource: 'widgets', verb: 'GET' })

export const rowTrail = () => (
  <div data-testid='page'>
    <div data-testid='row'>
      <RowWidget
        resourcesRefs={{ items: [ref('a'), ref('b')] } as never}
        uid='row'
        widget={{} as never}
        widgetData={{ allowedResources: ['widgets'], items: [{ resourceRefId: 'a', size: 12, xs: 24 }, { resourceRefId: 'b', size: 12, xs: 24 }] }}
      />
    </div>
    <div data-testid='after'>after</div>
  </div>
)

export const fixtures: Fixtures = { 'row-trail': rowTrail }
