import { Button, Card, Result } from 'antd'

import { type Fixtures } from './harness'

/**
 * `?fixture=result-title&width=<n>`: a result with a long title in the display face, once on its own and once inside a card (where a form's
 * result and a widget's state sit), in a column of the given width. resultTitle.spec.ts measures that neither goes wider than its column.
 */
const LONG = 'Composition acme-feedback-controller-configuration-eu-west-1 could not be created'
const result = () => <Result extra={<Button type='primary'>Back</Button>} status='success' subTitle='Nothing else to do.' title={LONG} />

export const fixtures: Fixtures = {
  'result-title': (params) => (
    <div style={{ display: 'grid', gap: 16, width: Number(params.get('width') ?? 390) }}>
      <div data-testid='plain'>{result()}</div>
      <div data-testid='in-card'><Card>{result()}</Card></div>
    </div>
  ),
}
