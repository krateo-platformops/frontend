// @vitest-environment jsdom
/**
 * ThemePreview — a sample of the portal in the values the surrounding Form holds, and in the portal's
 * own defaults for what it does not.
 */
import { fireEvent, render, waitFor } from '@testing-library/react'
import { Form, Input } from 'antd'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import { contrastRatio, tintOf } from '../../theme/contrast'
import { TAG_TINT_SHARE, themeColors } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'

import { resolveTheme, themeDefaults } from './themeDefaults'
import ThemePreview, { type ThemePreviewWidgetData } from './ThemePreview'

const DATA: ThemePreviewWidgetData = { body: 'Card content', brand: 'Acme', buttonLabel: 'Primary button', heading: 'Compositions', menuItems: ['Dashboard', 'Settings'], selectedIndex: 1, tag: 'Ready' }

const preview = (widgetData: ThemePreviewWidgetData = DATA) => <ThemePreview {...({ uid: 'u', widgetData } as unknown as WidgetProps<ThemePreviewWidgetData>)} />

const inForm = (initialValues: Record<string, unknown>) => (
  <ThemeModeProvider>
    <Form initialValues={initialValues}>
      <Form.Item hidden name='mode'><Input /></Form.Item>
      <Form.Item name='token.colorPrimary'><Input aria-label='primary' /></Form.Item>
      <Form.Item name='custom.sidebar.bgGradientStart'><Input aria-label='sidebar' /></Form.Item>
      {preview()}
    </Form>
  </ThemeModeProvider>
)

const tag = (container: HTMLElement) => container.querySelector<HTMLElement>('.ant-tag')!
/** A hex colour as the browser's CSSOM reports it. */
const rgb = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16)
  return `rgb(${value >> 16}, ${(value >> 8) & 255}, ${value & 255})`
}
/** The main colour the sample is drawn with: antd writes it as a variable of the class its parts carry. */
const primary = (container: HTMLElement) => {
  const scope = [...container.querySelector('.ant-btn')!.classList].find((name) => name.startsWith('css-var-'))!
  const sheet = [...document.querySelectorAll('style')].map((style) => style.textContent).join('\n')
  const rules = [...sheet.matchAll(new RegExp(`\\.${scope}[^{]*\\{[^}]*--ant-color-primary:\\s*([^;}]+)`, 'g'))]
  return rgb(rules.at(-1)![1].trim())
}
const sider = (container: HTMLElement) => container.querySelector<HTMLElement>('.ant-layout-sider')!

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

afterEach(() => { document.body.innerHTML = '' })

describe('resolveTheme', () => {
  it('shows the portal\'s default for every field the Form does not hold', () => {
    expect(resolveTheme({}, 'light').theme).toEqual(themeDefaults('light'))
    expect(resolveTheme(undefined, 'dark').theme).toEqual(themeDefaults('dark'))
  })

  it('takes the Form\'s values, trimmed, over the defaults', () => {
    const { theme } = resolveTheme({ 'custom.menu.itemColor': ' #112233 ', 'token.colorPrimary': '#ff0000', 'token.fontSize': 16 }, 'light')
    expect(theme.colorPrimary).toBe('#ff0000')
    expect(theme.itemColor).toBe('#112233')
    expect(theme.fontSize).toBe(16)
    expect(theme.colorBorder).toBe(themeDefaults('light').colorBorder)
  })

  it('treats an empty string and a cleared number as unset', () => {
    const { theme } = resolveTheme({ 'token.colorPrimary': '', 'token.fontSize': null }, 'light')
    expect(theme.colorPrimary).toBe(themeDefaults('light').colorPrimary)
    expect(theme.fontSize).toBe(themeDefaults('light').fontSize)
  })

  it('draws a pinned mode\'s defaults, whatever mode the page is in', () => {
    const { mode, theme } = resolveTheme({ mode: 'dark' }, 'light')
    expect(mode).toBe('dark')
    expect(theme.colorBgLayout).toBe(themeDefaults('dark').colorBgLayout)
    expect(themeDefaults('dark').colorBgLayout).not.toBe(themeDefaults('light').colorBgLayout)
  })

  it('CONTROL: a mode that is not light or dark is ignored', () => {
    expect(resolveTheme({ mode: 'sepia' }, 'light').mode).toBe('light')
  })
})

describe('ThemePreview', () => {
  it('is a picture of the portal: no landmark and no heading of its own inside the page', () => {
    const { container } = render(<ThemeModeProvider>{preview()}</ThemeModeProvider>)
    expect(container.querySelector('main')).toBeNull()
    expect(container.querySelector('aside:not([role="presentation"])')).toBeNull()
    expect(container.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull()
  })

  it('draws the sample text it is given, and only that', () => {
    const { container } = render(<ThemeModeProvider>{preview()}</ThemeModeProvider>)
    for (const text of ['Acme', 'Dashboard', 'Settings', 'Compositions', 'Card content', 'Ready', 'Primary button']) {
      expect(container.textContent).toContain(text)
    }
    const empty = render(<ThemeModeProvider>{preview({})}</ThemeModeProvider>)
    expect(empty.container.querySelector('.ant-tag')).toBeNull()
    expect(empty.container.querySelector('.ant-btn')).toBeNull()
  })

  it('draws the portal\'s default outside a Form', () => {
    const { container } = render(<ThemeModeProvider>{preview()}</ThemeModeProvider>)
    expect(primary(container)).toBe(rgb(themeDefaults('light').colorPrimary))
    expect(sider(container).style.background).toContain(rgb(themeDefaults('light').sidebarStart))
  })

  it('shows the Form\'s values, and follows an edit with no request', async () => {
    const { container, getByLabelText } = render(inForm({ 'custom.sidebar.bgGradientStart': '#123456', 'token.colorPrimary': '#ff0000' }))
    expect(primary(container)).toBe('rgb(255, 0, 0)')
    expect(sider(container).style.background).toContain('rgb(18, 52, 86)')

    fireEvent.change(getByLabelText('primary'), { target: { value: '#00ff00' } })
    await waitFor(() => { expect(primary(container)).toBe('rgb(0, 255, 0)') })
  })

  it('CONTROL: a field the Form leaves empty is drawn in the default, not in the last value', async () => {
    const { container, getByLabelText } = render(inForm({ 'token.colorPrimary': '#ff0000' }))
    expect(primary(container)).toBe('rgb(255, 0, 0)')

    fireEvent.change(getByLabelText('primary'), { target: { value: '' } })
    await waitFor(() => { expect(primary(container)).toBe(rgb(themeDefaults('light').colorPrimary)) })
  })

  it.each(['light', 'dark'] as const)('the sample status tag has the colours of a status on a %s page, readable on the card, whatever the main colour is', (mode) => {
    const { container } = render(inForm({ mode, 'token.colorPrimary': '#ffee00' }))
    const { success } = themeColors(mode)
    expect(tag(container).style.color).toBe(rgb(success))
    const { colorBgContainer } = themeDefaults(mode)
    expect(contrastRatio(success, tintOf(success, TAG_TINT_SHARE / 100, colorBgContainer))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('ThemePreview contrastCheck', () => {
  const checked = (initialValues: Record<string, unknown>, widgetData: ThemePreviewWidgetData = { ...DATA, contrastCheck: true }) => (
    <ThemeModeProvider>
      <Form initialValues={initialValues}>
        <Form.Item name='token.colorText'><Input aria-label='text' /></Form.Item>
        <Form.Item name='token.colorBgContainer'><Input aria-label='card' /></Form.Item>
        <Form.Item name='token.colorBgLayout'><Input aria-label='page' /></Form.Item>
        {preview(widgetData)}
      </Form>
    </ThemeModeProvider>
  )

  it('says the contrast of the text on the card and on the page, and passes readable colours', () => {
    const { getByTestId } = render(checked({ 'token.colorBgContainer': '#ffffff', 'token.colorText': '#000000' }))
    expect(getByTestId('theme-contrast').textContent).toContain('Text on card background: contrast 21.0 : 1, passes AA.')
    expect(getByTestId('theme-contrast').querySelector('.ant-alert')).toBeNull()
  })

  it('says, for each saved colour of the other side, that this mode does not use it', () => {
    const { getByTestId } = render(checked({ 'token.colorBgLayout': '#0f161d', 'token.colorText': '#e8eef2' }))
    const text = getByTestId('theme-contrast').textContent ?? ''
    expect(text).toContain('Page background: Not used in light mode: this color is for the dark theme.')
    expect(text).toContain('Text: Not used in light mode: this color is for the dark theme.')
    expect(text).not.toContain('Card background: Not used')
  })

  it('says nothing about a ground this mode does not draw (a dark page while the portal is light)', () => {
    const { getByTestId } = render(checked({ 'token.colorBgLayout': '#0f161d' }))
    expect(getByTestId('theme-contrast').textContent).toContain('card background')
    expect(getByTestId('theme-contrast').textContent).not.toContain('page background')
  })

  it('warns when the text is too close to the card, as the person types', async () => {
    const { getByLabelText, getByTestId } = render(checked({ 'token.colorBgContainer': '#ffffff', 'token.colorText': '#000000' }))
    fireEvent.change(getByLabelText('text'), { target: { value: '#eeeeee' } })
    await waitFor(() => { expect(getByTestId('theme-contrast').querySelector('.ant-alert-warning')).not.toBeNull() })
    expect(getByTestId('theme-contrast').textContent).toContain('Text on card background: contrast 1.1 : 1, below the 4.5 : 1')
  })

  it('CONTROL: a colour it cannot read is left out, and without contrastCheck there is no line', () => {
    const unreadable = render(checked({ 'token.colorBgContainer': 'white', 'token.colorText': '#000000' }))
    expect(unreadable.getByTestId('theme-contrast').textContent).not.toContain('card background')
    expect(unreadable.getByTestId('theme-contrast').textContent).toContain('page background')
    document.body.innerHTML = ''
    const absent = render(checked({ 'token.colorText': '#000000' }, DATA))
    expect(absent.queryByTestId('theme-contrast')).toBeNull()
  })
})

describe('ThemePreview contrastCheck: the ratio is written as the viewer writes numbers', () => {
  it('says "1,1" in Italian and "1.1" in English', async () => {
    const { setLocale } = await import('../../i18n')
    await setLocale('it')
    const { getByTestId } = render(
      <ThemeModeProvider>
        <Form initialValues={{ 'token.colorBgContainer': '#ffffff', 'token.colorText': '#eeeeee' }}>
          <Form.Item name='token.colorText'><Input aria-label='text' /></Form.Item>
          <Form.Item name='token.colorBgContainer'><Input aria-label='card' /></Form.Item>
          {preview({ ...DATA, contrastCheck: true })}
        </Form>
      </ThemeModeProvider>,
    )
    expect(getByTestId('theme-contrast').textContent).toContain('contrasto 1,1 : 1')
    await setLocale('en')
  })
})
