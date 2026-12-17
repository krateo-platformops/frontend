// @vitest-environment jsdom
/**
 * ThemePreview on the Platform tab: the menu labels in the viewer's language by catalog key (the English words as the
 * fallback), the sidebar wide enough for them, and the heading and ground in the PREVIEWED mode, not the page's.
 */
import { render, screen } from '@testing-library/react'
import { Form, Input } from 'antd'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import { i18n, setLocale } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'

import { themeDefaults } from './themeDefaults'
import ThemePreview, { siderWidthFor, type ThemePreviewWidgetData } from './ThemePreview'

const BUNDLE = 'translation'

const DATA: ThemePreviewWidgetData = {
  body: 'Card content',
  heading: 'Compositions',
  menuItemKeys: ['test.menu.dashboard', 'test.menu.compositions', ''],
  menuItems: ['Dashboard', 'Compositions', 'Settings'],
  selectedIndex: 1,
}

const rgb = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16)
  return `rgb(${value >> 16}, ${(value >> 8) & 255}, ${value & 255})`
}

const preview = (widgetData: ThemePreviewWidgetData = DATA, mode?: 'dark' | 'light') => (
  <ThemeModeProvider>
    <Form initialValues={mode ? { mode } : undefined}>
      <Form.Item hidden name='mode'><Input /></Form.Item>
      <ThemePreview {...({ uid: 'u', widgetData } as unknown as WidgetProps<ThemePreviewWidgetData>)} />
    </Form>
  </ThemeModeProvider>
)

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
beforeEach(() => {
  i18n.addResources('en', BUNDLE, { 'test.menu.compositions': 'Compositions', 'test.menu.dashboard': 'Dashboard' })
  i18n.addResources('it', BUNDLE, { 'test.menu.compositions': 'Composition', 'test.menu.dashboard': 'Pannello' })
})
afterEach(async () => {
  document.body.innerHTML = ''
  i18n.removeResourceBundle('en', BUNDLE)
  i18n.removeResourceBundle('it', BUNDLE)
  await setLocale('en')
})

describe('ThemePreview menuItemKeys', () => {
  it('shows each label in the viewer\'s language, and the label as written where the key is empty or has no entry', async () => {
    await setLocale('it')
    render(preview())
    expect(screen.getByText('Pannello')).toBeTruthy()
    expect(screen.getByText('Composition')).toBeTruthy()
    // The third has an empty key: its own label.
    expect(screen.getByText('Settings')).toBeTruthy()
    expect(screen.queryByText('Dashboard')).toBeNull()
  })

  it('shows the label when the catalog has no entry for the key', async () => {
    await setLocale('it')
    render(preview({ ...DATA, menuItemKeys: ['test.menu.absent'] }))
    expect(screen.getByText('Dashboard')).toBeTruthy()
  })

  it('without keys the labels are as before', () => {
    render(preview({ menuItems: ['Dashboard', 'Settings'] }))
    expect(screen.getByText('Dashboard')).toBeTruthy()
  })
})

describe('ThemePreview sidebar width', () => {
  it('is as wide as the longest label needs, between the floor and the cap', () => {
    expect(siderWidthFor(['A', 'B'], 14)).toBe(96)
    expect(siderWidthFor(['Dashboard', 'Compositions', 'Settings'], 14)).toBeGreaterThan(96)
    expect(siderWidthFor(['Compositions'], 14)).toBeGreaterThan(siderWidthFor(['Composition'], 14))
    expect(siderWidthFor(['An extremely long menu label that no sidebar should grow to hold'], 14)).toBe(168)
  })

  it('is the width the labels ask for in the DOM', () => {
    const { container } = render(preview())
    const sider = container.querySelector<HTMLElement>('.ant-layout-sider')!
    expect(Number.parseInt(sider.style.width, 10)).toBe(siderWidthFor(['Dashboard', 'Compositions', 'Settings'], themeDefaults('light').fontSize))
  })
})

describe('ThemePreview follows the previewed mode', () => {
  it('draws the ground and the heading in the previewed dark theme, whatever mode the page is in', () => {
    const { container } = render(preview(DATA, 'dark'))
    const layout = container.querySelector<HTMLElement>('[data-testid="theme-preview"]')!
    expect(layout.style.background).toContain(rgb(themeDefaults('dark').colorBgLayout).replace('rgb', 'rgb'))
    const content = layout.querySelector<HTMLElement>(':scope > div')!
    expect(content.style.color).toBe(rgb(themeDefaults('dark').colorText))
  })

  it('and in the previewed light theme', () => {
    const { container } = render(preview(DATA, 'light'))
    const layout = container.querySelector<HTMLElement>('[data-testid="theme-preview"]')!
    expect(layout.style.color).toBe(rgb(themeDefaults('light').colorText))
  })
})
