import { Form, Input } from 'antd'

import ThemePreview from '../src/widgets/ThemePreview/ThemePreview'

import type { Fixtures } from './harness'

/**
 * `?fixture=theme-preview&width=1240[&lang=it]&mode=dark[&preview=light]`: the Theme preview of the Platform tab as a chart writes it, its menu
 * labels given by catalog key with the English words as the fallback. themePreview.spec.ts reads the labels, the menu's width and
 * the heading's and card's colours against the previewed mode.
 */
export const themePreview = (width: number, previewMode?: 'dark' | 'light') => (
  <div style={{ width }}>
    <Form initialValues={previewMode ? { mode: previewMode } : undefined}>
      <Form.Item hidden name='mode'><Input /></Form.Item>
      <ThemePreview
        resourcesRefs={{ items: [] }}
        uid='tp'
        widget={{} as never}
        widgetData={{
          body: 'Card content with body text.',
          brand: 'Acme',
          buttonLabel: 'Primary button',
          heading: 'Compositions',
          menuItemKeys: ['app.dashboard.nav.label', 'app.compositions.header.title', 'app.settings.header.title'],
          menuItems: ['Dashboard', 'Compositions', 'Settings'],
          selectedIndex: 1,
          tag: 'Ready',
        }}
      />
    </Form>
  </div>
)

const modeOf = (value: string | null): 'dark' | 'light' | undefined => (value === 'dark' || value === 'light' ? value : undefined)

export const fixtures: Fixtures = {
  'theme-preview': (params) => themePreview(Number(params.get('width') ?? 1240), modeOf(params.get('preview'))),
}

export const followsLang = ['theme-preview']
