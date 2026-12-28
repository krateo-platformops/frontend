import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-detail-line&width=<n>`: a Listy with `subSecondaryPlacement: detail`, in a card `width` wide (the conditions card is a side card):
 * a row with a long message and a detail line, and a row with neither a long message nor a detail line (listDetailLine.spec.ts).
 */
const LONG = 'template refused: orders-db/templates/networkpolicy.yaml: parse error at (orders-db/templates/networkpolicy.yaml:27): function "lookupSecretStore" not defined, while rendering the chart for release team-payments/orders-db'

export const listDetailLine = (width: number) => (
  <div data-testid='card' style={{ width }}>
    <ListView
      itemTemplate={{ primaryText: '{name}', secondaryText: '{date}', subPrimaryText: '{message}', subSecondaryPlacement: 'detail', subSecondaryText: '{hint}' }}
      items={[
        { date: '24 Dec', hint: 'Edit its values, or ask the blueprint’s owner if they look right.', message: LONG, name: 'ChartRenderable · TemplateRefused' },
        { date: '23 Dec', hint: '', message: 'resolved', name: 'ApiResolved · Resolved' },
        { date: '22 Dec', hint: 'Check the address is reachable from the cluster.', message: 'https://registry.example.com/charts/orders-db/2.4.1/orders-db-2.4.1.tgz?signature=3f9a1c0b7d5e4a2f8c6d1b9e0a7f3c5d2e8b4a6c1d9f7e3b5a0c2d4e6f8a1b3c', name: 'ChartFetched · FetchFailed' },
      ]}
      rowKey='detail'
    />
  </div>
)

export const fixtures: Fixtures = {
  'list-detail-line': (params) => listDetailLine(Number(params.get('width') ?? 370)),
}
