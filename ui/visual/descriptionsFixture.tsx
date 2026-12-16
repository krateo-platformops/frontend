import Descriptions from '../src/widgets/Descriptions/Descriptions'

/**
 * `?fixture=descriptions-value-style`: a form-variant Descriptions with code values (the default) and sentence values
 * (`valueStyle: text`), side by side, at a width where a sentence wraps.
 */
const widgetData = {
  items: [
    { label: 'Blueprint', value: 'orders-api' },
    { label: 'Namespace', value: 'team-alpha', valueStyle: 'code' },
    { label: 'Upgrades', value: 'Upgrades are blocked until the controller runs, then each composition is checked against the new values schema.', valueStyle: 'text' },
    { label: 'Values check', value: 'All 12 compositions pass the new schema; nothing needs to change before you upgrade.', valueStyle: 'text' },
  ],
  variant: 'form',
}

export const descriptionsValueStyle = () => (
  <div style={{ width: 420 }}>
    <Descriptions resourcesRefs={{ items: [] }} uid='vs' widget={{} as never} widgetData={widgetData as never} />
  </div>
)
