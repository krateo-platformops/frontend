// @vitest-environment jsdom
/**
 * A saved Theme reaches antd in full, live, and Reset takes every value back without a reload: the Theme widget mounted under the
 * ThemeModeProvider, the token a component reads (`theme.useToken`) and the CSS antd emitted, in light and dark.
 */
import { act, cleanup, render } from '@testing-library/react'
import { Table, theme as antdTheme } from 'antd'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ThemeModeProvider, useThemeMode } from '../context/ThemeModeContext'
import type { WidgetProps } from '../types/Widget'
import Theme, { type ThemeWidgetData } from '../widgets/Theme/Theme'

import { getAntdTheme } from './themeSeeds'
import type { ThemeMode } from './tokens'

const SAVED = { colorBgContainer: '#16202a', colorBgLayout: '#0f161d', colorBorder: '#34444f', colorPrimary: '#3db8a8', colorText: '#e8eef2', fontFamily: 'Georgia, serif', fontSize: 14 }

beforeAll(() => {
  window.ResizeObserver = class {
    disconnect = vi.fn()
    observe = vi.fn()
    unobserve = vi.fn()
  }
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: () => undefined, addListener: () => undefined, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: () => undefined }),
    writable: true,
  })
})
afterEach(async () => {
  cleanup()
  await act(async () => { await Promise.resolve() })
  document.documentElement.removeAttribute('style')
  document.documentElement.removeAttribute('data-theme')
  localStorage.clear()
  document.head.querySelectorAll('style').forEach((node) => { node.remove() })
})

let read: ReturnType<typeof antdTheme.useToken>['token'] | undefined
const Probe = () => {
  read = antdTheme.useToken().token
  return <Table columns={[{ dataIndex: 'a', title: 'A' }]} dataSource={[{ a: 1, key: 1 }]} />
}

const mount = (data: ThemeWidgetData, mode: ThemeMode) => {
  let setData: (next: ThemeWidgetData) => void = () => undefined
  const Harness = () => {
    const [current, update] = useState(data)
    setData = update
    return <Theme {...({ widgetData: current } as unknown as WidgetProps<ThemeWidgetData>)} />
  }
  localStorage.setItem('krateo-theme-mode', mode)
  const view = render(<ThemeModeProvider><Harness /><Probe /></ThemeModeProvider>)
  const refetch = (next: ThemeWidgetData) => {
    act(() => { setData(next) })
  }
  return { ...view, refetch }
}

const stockToken = (mode: ThemeMode) => antdTheme.getDesignToken(getAntdTheme(mode))

describe.each(['light', 'dark'] as const)('a saved Theme reaches antd (%s)', (mode) => {
  it('every saved value is the token a component reads', () => {
    mount({ token: SAVED }, mode)
    expect([read!.colorBgContainer, read!.colorBgLayout, read!.colorBorder, read!.colorText, read!.fontFamily])
      .toEqual([SAVED.colorBgContainer, SAVED.colorBgLayout, SAVED.colorBorder, SAVED.colorText, SAVED.fontFamily])
  })

  it('the CSS antd emitted carries them', () => {
    mount({ token: SAVED }, mode)
    const sheet = [...document.querySelectorAll('style')].map((node) => node.textContent ?? '').join('\n').toLowerCase()
    expect(sheet).toContain('--ant-color-bg-layout:#0f161d')
    expect(sheet).toContain('--ant-color-bg-container:#16202a')
    expect(sheet).toContain('--ant-color-border:#34444f')
    expect(sheet).toContain('--ant-color-text:#e8eef2')
    // 14 saved: body 14, and antd's 12 (tables, controls) stays 12, never under 12.
    expect(sheet).toContain('--ant-font-size:12px')
    expect(document.documentElement.style.getPropertyValue('--krateo-text-body')).toBe('14px')
  })

  it('18 saved: running text 18, tables and controls 14, labels 16', () => {
    mount({ token: { fontSize: 18 } }, mode)
    const sheet = [...document.querySelectorAll('style')].map((node) => node.textContent ?? '').join('\n').toLowerCase()
    expect(sheet).toContain('--ant-font-size:14px')
    const root = document.documentElement.style
    expect([root.getPropertyValue('--krateo-text-body'), root.getPropertyValue('--krateo-text-label')]).toEqual(['18px', '16px'])
  })

  it('Reset: the theme removed, every value is the stock one again, without a reload', () => {
    const { refetch } = mount({ token: SAVED }, mode)
    expect(read!.colorBgLayout).toBe(SAVED.colorBgLayout)
    refetch({})
    const stock = stockToken(mode)
    expect([read!.colorBgContainer, read!.colorBgLayout, read!.colorBorder, read!.colorText, read!.fontFamily, read!.fontSize, read!.colorTextSecondary, read!.colorPrimary])
      .toEqual([stock.colorBgContainer, stock.colorBgLayout, stock.colorBorder, stock.colorText, stock.fontFamily, stock.fontSize, stock.colorTextSecondary, stock.colorPrimary])
  })

  it('one value removed from the theme goes back to the stock, the others stay', () => {
    const { refetch } = mount({ token: SAVED }, mode)
    refetch({ token: { ...SAVED, colorBgLayout: undefined } })
    expect(read!.colorBgLayout).toBe(stockToken(mode).colorBgLayout)
    expect(read!.colorBgContainer).toBe(SAVED.colorBgContainer)
  })

  it('no theme saved: the stock theme, as it was', () => {
    mount({}, mode)
    const stock = stockToken(mode)
    expect([read!.colorBgContainer, read!.colorBgLayout, read!.colorText, read!.fontSize]).toEqual([stock.colorBgContainer, stock.colorBgLayout, stock.colorText, stock.fontSize])
  })

  it('an unusable value falls back to the default, the rest applies', () => {
    mount({ token: { colorBgLayout: 'tomato', colorText: SAVED.colorText } }, mode)
    expect(read!.colorBgLayout).toBe(stockToken(mode).colorBgLayout)
    expect(read!.colorText).toBe(SAVED.colorText)
  })
})

describe('a Theme saved for dark pins the mode', () => {
  const Toggle = () => {
    const { mode, setMode } = useThemeMode()
    return <button data-mode={mode} onClick={() => { setMode('light') }} type='button'>to light</button>
  }
  const Locked = () => <span data-testid='locked'>{String(useThemeMode().modeLocked)}</span>
  const withTheme = (data: ThemeWidgetData | undefined, stored?: string) => {
    if (stored) { localStorage.setItem('krateo-theme-mode-locked', stored) }
    return render(<ThemeModeProvider><Theme {...({ widgetData: data } as unknown as WidgetProps<ThemeWidgetData>)} /><Locked /></ThemeModeProvider>)
  }
  it('the mode is locked when the Theme names one, and open when it does not', () => {
    expect(withTheme({ mode: 'dark', token: SAVED }).getByTestId('locked').textContent).toBe('true')
    cleanup()
    expect(withTheme({ token: SAVED }).getByTestId('locked').textContent).toBe('false')
  })
  it('a Theme that is not read yet decides nothing: the last known answer is used from the first render (no switch shown and taken away)', () => {
    expect(withTheme(undefined, 'true').getByTestId('locked').textContent).toBe('true')
    cleanup()
    localStorage.clear()
    expect(withTheme(undefined).getByTestId('locked').textContent).toBe('false')
  })
  it('a Theme read later that leaves the mode open unlocks it, and the answer is remembered', () => {
    const view = withTheme({ mode: 'dark', token: SAVED })
    expect(localStorage.getItem('krateo-theme-mode-locked')).toBe('true')
    view.rerender(<ThemeModeProvider><Theme {...({ widgetData: { token: SAVED } } as unknown as WidgetProps<ThemeWidgetData>)} /><Locked /></ThemeModeProvider>)
    expect(view.getByTestId('locked').textContent).toBe('false')
    expect(localStorage.getItem('krateo-theme-mode-locked')).toBe('false')
  })
  it('a person who switches to light is put back on dark at once: the dark values never land on the light theme', () => {
    localStorage.setItem('krateo-theme-mode', 'light')
    const { getByText } = render(<ThemeModeProvider><Theme {...({ widgetData: { mode: 'dark', token: SAVED } } as unknown as WidgetProps<ThemeWidgetData>)} /><Toggle /><Probe /></ThemeModeProvider>)
    expect(getByText('to light').dataset.mode).toBe('dark')
    act(() => { getByText('to light').click() })
    expect(getByText('to light').dataset.mode).toBe('dark')
    expect(read!.colorBgLayout).toBe(SAVED.colorBgLayout)
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })
})
