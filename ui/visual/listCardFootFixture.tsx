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

const card = (testId: string, width: number, provider: string, display?: 'buttons' | 'menu') => (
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
        rowActionsDisplay: display,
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
    {card('menu', 326, '{provider}', 'menu')}
  </Space>
)

/**
 * `?fixture=list-row-narrow`: default List rows (title, a description, a long mono provider text, a time and a pill on
 * the right, and the kebab) in a narrow column (300px) and a wide one (760px). listRowNarrow.spec.ts measures that the row's
 * own text keeps most of the row and that nothing passes the edge when narrow, and that the wide row is the one line it was.
 */
const narrowActions = {
  navigate: [{ id: 'open', path: '/open', type: 'navigate' }],
} as unknown as WidgetActions
const narrowRows = [
  { desc: 'Digest pinned, chart renders, values match the schema.', name: 'Validated here', pill: 'Done', ref: 'blueprint-record-<name>: validated.*', when: '1 giorno fa' },
  { desc: 'A fresh locked-down namespace, installed and tested.', name: 'Sandbox-tested at this digest', pill: 'Pending', ref: 'blueprint-rollout: last-test, tested-digest', when: '3 ore fa' },
]
const narrowRow = (testId: string, width: number) => (
  <div data-testid={testId} style={{ width }}>
    <ListView
      actions={narrowActions}
      itemTemplate={{
        extraTag: { color: 'green', text: '{pill}' },
        primaryText: '{name}',
        rowActions: [{ actionId: 'open', label: 'Open' }],
        secondaryText: '{when}',
        subPrimaryText: '{desc}',
        subSecondaryText: '{ref}',
      } as never}
      items={narrowRows}
      rowKey='name'
    />
  </div>
)
export const listRowNarrow = () => (
  <Space orientation='vertical' size='large'>
    {narrowRow('row-narrow', 300)}
    {narrowRow('row-wide', 760)}
  </Space>
)

/**
 * `?fixture=list-stat-wide-value`: a stats strip whose value is a phrase wider than its tile at a phone's width
 * ("In esecuzione"). listStatWideValue.spec.ts checks the value stays inside its tile.
 */
export const listStatWideValue = () => (
  <div data-testid='strip' style={{ width: 326 }}>
    <ListView
      itemTemplate={{ primaryText: '{title}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: '{caption}' }}
      items={[
        { caption: 'Il controller è attivo', title: 'Controller', value: 'In esecuzione' },
        { caption: 'nessuna', title: 'Composizioni', value: 'Nessuna' },
      ]}
      rowKey='title'
    />
  </div>
)
