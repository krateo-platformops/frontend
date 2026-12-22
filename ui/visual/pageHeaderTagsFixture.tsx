import PageHeader, { type PageHeaderWidgetData } from '../src/widgets/PageHeader/PageHeader'

import type { Fixtures } from './harness'

/** `?fixture=page-header-tags`: a header with its pills below the subtitle, above the same header with them beside the title. */
const draw = (uid: string, extra: Partial<PageHeaderWidgetData>) => (
  <div style={{ marginBottom: 24 }}>
    <PageHeader
      resourcesRefs={{ items: [] }}
      uid={uid}
      widgetData={{ items: [], subtitle: 'Composition · acme · created 3 weeks ago', tags: [{ color: 'green', label: 'Ready' }, { color: 'orange', label: 'Updating' }], title: 'Role', ...extra }}
    />
  </div>
)

export const pageHeaderTags = () => (
  <>
    {draw('below', { tagsPlacement: 'below' })}
    {draw('title', {})}
  </>
)

export const fixtures: Fixtures = { 'page-header-tags': pageHeaderTags }
