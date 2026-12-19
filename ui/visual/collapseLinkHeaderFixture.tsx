import Collapse, { type CollapseWidgetData } from '../src/widgets/Collapse/Collapse'

import type { Fixtures } from './harness'

/** `?fixture=collapse-link-header`: the link header (open, so its body shows) above antd's own header. */
const draw = (uid: string, extra: Record<string, unknown>) => (
  <div style={{ marginBottom: 24 }}>
    <Collapse
      resourcesRefs={{ items: [] }}
      uid={uid}
      widgetData={{
        allowedResources: [],
        defaultActiveKey: ['details'],
        itemTemplate: { primaryText: '{name}' },
        items: [{ count: 2, dataSource: [{ name: 'storefront' }, { name: 'checkout' }], key: 'details', label: 'Show details' }],
        ...extra,
      } as unknown as CollapseWidgetData}
    />
  </div>
)

export const collapseLinkHeader = () => (
  <>
    {draw('link', { headerVariant: 'link' })}
    {draw('default', {})}
  </>
)

export const fixtures: Fixtures = { 'collapse-link-header': collapseLinkHeader }
