import Descriptions, { type DescriptionsWidgetData } from '../src/widgets/Descriptions/Descriptions'

import type { Fixtures } from './harness'

/** `?fixture=descriptions-form-inline`: the form variant with labels beside the values, above the same list with the label above. */
const items = [{ label: 'Name', value: 'storefront' }, { label: 'Namespace', value: 'shop' }, { label: 'Owner references', tags: ['admin', 'viewer'] }]
const draw = (uid: string, extra: Record<string, unknown>) => (
  <div style={{ marginBottom: 24 }}>
    <Descriptions resourcesRefs={{ items: [] }} uid={uid} widgetData={{ allowedResources: [], items, variant: 'form', ...extra } as unknown as DescriptionsWidgetData} />
  </div>
)

export const descriptionsFormInline = () => (
  <>
    {draw('inline', { labelLayout: 'inline' })}
    {draw('above', {})}
  </>
)

export const fixtures: Fixtures = { 'descriptions-form-inline': descriptionsFormInline }
