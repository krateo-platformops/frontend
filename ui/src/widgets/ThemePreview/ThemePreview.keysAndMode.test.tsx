// @vitest-environment jsdom
/**
 * ThemePreview on the Platform tab: the menu labels in the viewer's language by catalog key (the English words as the
 * fallback), the sidebar wide enough for them, and the heading and ground in the PREVIEWED mode, not the page's.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { render, screen } from '@testing-library/react'
import { Form, Input } from 'antd'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import { i18n, setLocale } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'

import { themeDefaults } from './themeDefaults'
import ThemePreview, { type ThemePreviewWidgetData } from './ThemePreview'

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
  it('sizes itself from its labels: its width is max-content, held between a floor and a cap by its class', () => {
    const { container } = render(preview())
    const sider = container.querySelector<HTMLElement>('.ant-layout-sider')!
    expect(sider.style.width).toBe('max-content')
    expect(sider.className).toMatch(/sider/)
    // The bounds are the stylesheet's, read as the other CSS rules of the widgets are.
    const css = readFileSync(join(__dirname, 'ThemePreview.module.css'), 'utf8')
    expect(css).toMatch(/min-width:\s*96px/)
    expect(css).toMatch(/max-width:\s*168px/)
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
