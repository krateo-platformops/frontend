import Descriptions, { type DescriptionsWidgetData } from '../src/widgets/Descriptions/Descriptions'

import type { Fixtures } from './harness'

/** `?fixture=descriptions-label-column`: the list with `labelColumn` and tag values, above the same list without them. */
const items = [
  { label: 'Name', value: 'storefront' },
  { label: 'Namespace', value: 'shop' },
  { label: 'Owner references', tagColor: 'green', tags: ['admin', 'viewer', 'billing-operators'] },
]
const draw = (uid: string, extra: Record<string, unknown>) => (
  <div style={{ marginBottom: 24 }}>
    <Descriptions resourcesRefs={{ items: [] }} uid={uid} widgetData={{ allowedResources: [], items, ...extra } as unknown as DescriptionsWidgetData} />
  </div>
)

export const descriptionsLabelColumn = () => (
  <>
    {draw('aligned', { column: 1, labelColumn: true })}
    {draw('plain', { column: 1, items: items.map(({ label, tags }) => ({ label, value: tags ? tags.join(', ') : 'x' })) })}
  </>
)

export const fixtures: Fixtures = { 'descriptions-label-column': descriptionsLabelColumn }
