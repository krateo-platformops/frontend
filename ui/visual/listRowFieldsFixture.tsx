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
const proposal = {
  en: { doc: 'Doc for chart-inspector', fix: 'Legacy widget fix', na: 'Kind check n/a · Target unverified', notServed: 'Kind not served', wait: 'Waiting for a decision' },
  it: { doc: 'Doc per chart-inspector', fix: 'Correzione del widget legacy', na: 'Verifica del tipo n/d · Destinazione non verificata', notServed: 'Tipo non servito', wait: 'In attesa di una decisione' },
}

export const listCardExtraTag = (width: number, lang: 'en' | 'it' = 'en') => (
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
        { kind: 'Documentation', name: proposal[lang].doc, pill: proposal[lang].na, state: proposal[lang].wait },
        { kind: 'Policy', name: 'Policy', pill: proposal[lang].notServed, state: proposal[lang].wait },
        { kind: 'Widget', name: proposal[lang].fix, state: proposal[lang].wait },
      ]}
      rowKey='card-extra-tag'
    />
  </div>
)

export const fixtures: Fixtures = {
  'list-card-extra-tag': (params) => listCardExtraTag(Number(params.get('width') ?? 1240), params.get('lang') === 'it' ? 'it' : 'en'),
  'list-row-fields': (params) => listRowFields(
    Number(params.get('width') ?? 1240),
    params.get('lang') === 'it' ? 'it' : 'en',
    placementOf(params.get('placement')),
    params.get('reserve') === '1',
  ),
}
