import { Space } from 'antd'

import type { WidgetActions } from '../src/types/Widget'
import { ListView } from '../src/widgets/List/ListView'

/**
 * `?fixture=list-card-foot`: a card whose footer has a provider line and three actions, at a phone's card
 * width (`narrow`) and at a desktop card's (`wide`), plus a very long provider line. listCardFoot.spec.ts measures
 * that nothing in the footer passes the card's edge, that the actions wrap onto their own line when they do not
 * fit, and that with room the footer is the one line it was.
 */
const actions = {
  navigate: [
    { id: 'open', path: '/open', type: 'navigate' },
    { id: 'review', path: '/review', type: 'navigate' },
    { id: 'reject', path: '/reject', type: 'navigate' },
  ],
} as unknown as WidgetActions

const row = { name: 'Alert on gateway timeouts', provider: 's/w2 - proposta 3 mesi fa - 5 fonti di prova', ref: 'on prod-us (Downstream) 2026-12-16 - Waiting for a decision' }

const card = (testId: string, width: number, provider: string) => (
  <div data-testid={testId} style={{ width }}>
    <ListView
      actions={actions}
      itemTemplate={{
        description: '{name}',
        primaryText: '{name}',
        rowActions: [
          { actionId: 'open', label: 'Open proposal' },
          { actionId: 'review', label: 'Open change request' },
          { actionId: 'reject', label: 'Reject' },
        ],
        rowVariant: 'card',
        subSecondaryText: provider,
      }}
      items={[row]}
      rowKey='name'
    />
  </div>
)

export const listCardFoot = () => (
  <Space orientation='vertical' size='large'>
    {card('narrow', 326, '{provider}')}
    {card('long', 326, '{ref}')}
    {card('wide', 760, '{provider}')}
  </Space>
)
