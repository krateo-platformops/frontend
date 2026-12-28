// @vitest-environment jsdom
/**
 * A tenant Theme's primary colour reaches antd, not only the CSS variables (S8): the primary Button,
 * Steps, Tabs, Switch, Checkbox, Radio, Progress, Pagination and the Menu's selected row all paint
 * from it, in light and dark, and Reset / no Theme leaves the default brand exactly as it was.
 */
import { act, cleanup, render } from '@testing-library/react'
import { theme as antdTheme, Button, Checkbox, Pagination, Progress, Radio, Steps, Switch, Tabs } from 'antd'
import { useState, type ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ThemeModeProvider } from '../context/ThemeModeContext'
import type { WidgetProps } from '../types/Widget'
import Theme, { type ThemeWidgetData } from '../widgets/Theme/Theme'

import { getAntdTheme } from './themeSeeds'
import { derivePrimary, type ThemeMode } from './tokens'

const SEED = '#E4572E'
const rootVar = (name: string) => document.documentElement.style.getPropertyValue(name)
const css = () => [...document.querySelectorAll('style')].map((node) => node.textContent ?? '').join('\n').toLowerCase()

beforeAll(() => {
  window.ResizeObserver = class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() }
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: () => undefined, addListener: () => undefined, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: () => undefined, removeListener: () => undefined }),
    writable: true,
  })
})
// No vitest globals, so Testing Library does not unmount by itself: an antd component left mounted
// keeps React's scheduler (and its own timers) alive past the jsdom teardown.
afterEach(async () => {
  cleanup()
  await act(async () => { await Promise.resolve() })
  document.documentElement.removeAttribute('style')
  document.documentElement.removeAttribute('data-theme')
  localStorage.clear()
  document.head.querySelectorAll('style').forEach((node) => { node.remove() })
})

const mount = (data: ThemeWidgetData, mode: ThemeMode, children: ReactNode) => {
  let setData: (next: ThemeWidgetData) => void = () => undefined
  const Harness = () => {
    const [current, update] = useState(data)
    setData = update
    return <Theme {...({ widgetData: current } as unknown as WidgetProps<ThemeWidgetData>)} />
  }
  localStorage.setItem('krateo-theme-mode', mode)
  const view = render(<ThemeModeProvider><Harness />{children}</ThemeModeProvider>)
  const refetch = (next: ThemeWidgetData) => {
    act(() => {
      setData(next)
    })
  }
  return { ...view, refetch }
}

const COMPONENTS: Record<string, ReactNode> = {
  button: <Button type='primary'>Create</Button>,
  checkbox: <Checkbox checked>c</Checkbox>,
  pagination: <Pagination current={1} total={30} />,
  progress: <Progress percent={40} strokeColor={undefined} />,
  radio: <Radio checked>r</Radio>,
  steps: <Steps current={1} items={[{ title: 'a' }, { title: 'b' }]} />,
  switch: <Switch checked />,
  tabs: <Tabs items={[{ children: 'x', key: '1', label: 'one' }]} />,
}

describe.each(['light', 'dark'] as const)('tenant primary reaches antd (%s)', (mode) => {
  const painted = antdTheme.getDesignToken({ algorithm: [mode === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm, antdTheme.compactAlgorithm], token: { colorPrimary: SEED } }).colorPrimary.toLowerCase()
  it.each(Object.keys(COMPONENTS))('%s paints from the tenant primary, not the brand', (name) => {
    mount({ token: { colorPrimary: SEED } }, mode, COMPONENTS[name])
    const sheet = css()
    // the painted primary is antd's own derivation of the seed; the default violet is gone
    expect(sheet).toContain(`--ant-color-primary:${painted}`)
    expect(sheet).not.toContain(mode === 'dark' ? '#a86bdc' : '#9e00ff')
  })

  it('CSS variables derive from the same seed (selected row, bar, focus, hover)', () => {
    mount({ token: { colorPrimary: SEED } }, mode, null)
    expect(rootVar('--menuitembg-color')).toContain(SEED)
    expect(rootVar('--krateo-nav-item-selected-bar')).toBe(SEED)
    expect(rootVar('--krateo-color-border-focus')).toBe(SEED)
    expect(rootVar('--krateo-color-action-primary-hover')).toBe(derivePrimary(SEED, mode)!.vars['--krateo-color-action-primary-hover'])
    expect(rootVar('--krateo-color-action-primary-hover')).not.toBe('#8700DB')
  })

  it('Reset: with the theme removed the default brand is back, antd and variables', () => {
    const { refetch } = mount({ token: { colorPrimary: SEED } }, mode, COMPONENTS.button)
    refetch({})
    expect(rootVar('--menuitembg-color')).toBe('rgba(194, 122, 255, 0.16)')
    expect(rootVar('--krateo-nav-item-selected-bar')).toBe('#C27AFF')
    expect(rootVar('--primary-color')).toBe(mode === 'dark' ? '#C27AFF' : '#9E00FF')
  })

  it('DEFAULT unchanged: no primary returns the stock theme object itself', () => {
    expect(getAntdTheme(mode)).toBe(getAntdTheme(mode, undefined))
    expect(getAntdTheme(mode, 'not a colour')).toBe(getAntdTheme(mode))
    expect(getAntdTheme(mode, SEED)).not.toBe(getAntdTheme(mode))
  })
})
