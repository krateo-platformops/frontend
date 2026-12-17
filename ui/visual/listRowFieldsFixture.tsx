import type { WidgetActions } from '../src/types/Widget'
import { ListView } from '../src/widgets/List/ListView'

import type { Fixtures } from './harness'

/**
 * `?fixture=list-row-fields&width=<n>&lang=<en|it>&placement=<left|right>&reserve=<0|1>`: an installed-blueprints list. Each row has a name,
 * a version line, a status tag and, where the blueprint can be onboarded, a button; the one that cannot says why in `subSecondaryText`.
 * listRowFields.spec.ts reads where the reason, the tag and the button land with each option on and off.
 */
const words = {
  en: { action: 'Start onboarding', ready: 'Ready', reason: 'Its chart is not an OCI reference, so onboarding cannot start here yet.', wait: 'Not ready' },
  it: { action: 'Avvia onboarding', ready: 'Pronto', reason: 'Il suo chart non è un riferimento OCI, quindi per ora non si può avviare l’onboarding qui.', wait: 'Non pronto' },
}

const actions = { rest: [{ id: 'start', resourceRefId: 'ref', type: 'rest' }] } as unknown as WidgetActions

export const listRowFields = (width: number, lang: 'en' | 'it', placement?: 'left' | 'right', reserve?: boolean) => {
  const text = words[lang]
  const items = [
    { can: 'true', name: 'billing', state: text.wait, version: 'v4.1.2 · krateo-system' },
    { name: 'legacy-site', reason: text.reason, state: text.wait, version: 'v0.9.0 · krateo-system' },
    { can: 'true', name: 'metrics-stack', state: text.ready, version: 'v2.0.1 · krateo-system' },
    { can: 'true', name: 'shop', state: text.ready, version: 'v1.3.0 · krateo-system' },
  ]
  return (
    <div data-testid='list' style={{ width }}>
      <ListView
        actions={actions}
        itemTemplate={{
          primaryText: '{name}',
          reserveActionSlot: reserve,
          rowActions: [{ actionId: 'start', label: text.action, type: 'default', visibleWhenKey: 'can' }],
          rowActionsDisplay: 'buttons',
          secondaryText: '{state}',
          secondaryTextAsTag: true,
          subPrimaryText: '{version}',
          subSecondaryPlacement: placement,
          subSecondaryText: '{reason}',
        }}
        items={items}
        rowKey='row-fields'
      />
    </div>
  )
}

const placementOf = (value: string | null) => (value === 'left' || value === 'right' ? value : undefined)

/** `?fixture=list-card-extra-tag&width=<n>`: proposal cards with a state tag, a kind tag and, on some, a second amber pill (`extraTag`). */
export const listCardExtraTag = (width: number) => (
  <div data-testid='list' style={{ width }}>
    <ListView
      itemTemplate={{
        color: { value: '{stateColour}' },
        extraTag: { color: { default: 'amber', value: '{pillColour}' }, text: '{pill}' },
        primaryText: '{name}',
        rowVariant: 'card',
        secondaryText: '{state}',
        subPrimaryText: '{kind}',
      }}
      items={[
        { kind: 'Documentation', name: 'Doc for chart-inspector', pill: 'Kind check n/a · Target unverified', state: 'Waiting for a decision' },
        { kind: 'Policy', name: 'Policy', pill: 'Kind not served', state: 'Waiting for a decision' },
        { kind: 'Widget', name: 'Legacy widget fix', state: 'Waiting for a decision' },
      ]}
      rowKey='card-extra-tag'
    />
  </div>
)

export const fixtures: Fixtures = {
  'list-card-extra-tag': (params) => listCardExtraTag(Number(params.get('width') ?? 1240)),
  'list-row-fields': (params) => listRowFields(
    Number(params.get('width') ?? 1240),
    params.get('lang') === 'it' ? 'it' : 'en',
    placementOf(params.get('placement')),
    params.get('reserve') === '1',
  ),
}
