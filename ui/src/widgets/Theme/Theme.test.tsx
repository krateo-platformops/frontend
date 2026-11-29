// @vitest-environment jsdom
/**
 * Theme — what the tenant's overrides do to :root, and what happens when they change or go.
 *
 * The widget used to only SET properties, so an override an admin removed (or the whole theme, on
 * "Reset to the default theme") stayed on :root until the page was reloaded. It now undoes what it
 * applied and puts the defaults back, so a save in Settings is visible at once.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { act, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import type { WidgetProps } from '../../types/Widget'

import Theme, { type ThemeWidgetData } from './Theme'

const rootVar = (name: string) => document.documentElement.style.getPropertyValue(name)

/**
 * The Theme under a ThemeModeProvider that is mounted ONCE, with `setData` standing for a refetch of the
 * Theme CR. The provider re-emits the defaults whenever IT renders, which a refetch of the Theme does not
 * cause, so re-rendering the provider with the new data would hide the very bug under test.
 */
const mountTheme = (initial: ThemeWidgetData) => {
  let setData: (data: ThemeWidgetData) => void = () => undefined
  const Harness = () => {
    const [data, set] = useState(initial)
    setData = set
    return <Theme {...({ widgetData: data } as unknown as WidgetProps<ThemeWidgetData>)} />
  }
  const view = render(<ThemeModeProvider><Harness /></ThemeModeProvider>)
  const refetch = (data: ThemeWidgetData) => {
    act(() => { setData(data) })
  }
  return { ...view, refetch }
}

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: () => undefined, addListener: () => undefined, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: () => undefined, removeListener: () => undefined }),
    writable: true,
  })
})

afterEach(() => { document.documentElement.removeAttribute('style') })

describe('Theme: hover colour', () => {
  it('sets its own variable, leaving the selected colour alone', () => {
    mountTheme({ custom: { menu: { itemHoverColor: '#abcdef' } } })

    expect(rootVar('--krateo-nav-item-hover')).toBe('#abcdef')
    expect(rootVar('--krateo-nav-item-active')).toBe('#FFFFFF')
  })

  it('CONTROL: unset, the hover colour is what it always was (the selected label colour)', () => {
    mountTheme({})

    expect(rootVar('--krateo-nav-item-hover')).toBe(rootVar('--krateo-nav-item-active'))
  })

  it('goes back to the default when the override is removed', () => {
    const { refetch } = mountTheme({ custom: { menu: { itemHoverColor: '#abcdef' } } })
    refetch({})

    expect(rootVar('--krateo-nav-item-hover')).toBe('#FFFFFF')
  })

  it('the sidebar Menu styles a hovered row from that variable', () => {
    const css = readFileSync(resolve(__dirname, '../Menu/Menu.module.css'), 'utf8')
    expect(css).toMatch(/ant-menu-item-active:not\(\.ant-menu-item-selected\)[^}]*color: var\(--krateo-nav-item-hover\)/s)
  })
})

describe('Theme', () => {
  it('applies the tenant\'s overrides to :root', () => {
    mountTheme({ custom: { menu: { itemColor: '#112233' } }, token: { colorPrimary: '#ff0000', fontSize: 15 } })

    expect(rootVar('--primary-color')).toBe('#ff0000')
    expect(rootVar('--krateo-text-body')).toBe('15px')
    expect(rootVar('--menuitem-color')).toBe('#112233')
  })

  it('stops applying an override that is removed, restoring the default, without a reload', () => {
    const { refetch } = mountTheme({})
    const defaultPrimary = rootVar('--primary-color')
    expect(defaultPrimary).not.toBe('')

    refetch({ token: { colorPrimary: '#ff0000' } })
    expect(rootVar('--primary-color')).toBe('#ff0000')

    refetch({})
    expect(rootVar('--primary-color')).toBe(defaultPrimary)
  })

  it('keeps the overrides that remain when one of two is removed', () => {
    const { refetch } = mountTheme({ token: { colorBorder: '#00ff00', colorPrimary: '#ff0000' } })
    expect(rootVar('--border-color')).toBe('#00ff00')
    refetch({ token: { colorPrimary: '#ff0000' } })

    expect(rootVar('--primary-color')).toBe('#ff0000')
    expect(rootVar('--border-color')).not.toBe('#00ff00')
  })

  it('leaves the defaults on :root when the widget goes away', () => {
    const { refetch, unmount } = mountTheme({})
    const defaultPrimary = rootVar('--primary-color')
    refetch({ token: { colorPrimary: '#ff0000' } })
    unmount()

    expect(rootVar('--primary-color')).toBe(defaultPrimary)
  })
})
