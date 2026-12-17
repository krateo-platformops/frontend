// @vitest-environment jsdom
/**
 * `itemTemplate.iconVariant: inline`: the row's glyph alone, no disc and no tile, in the row's colour. A check or a cross before a
 * sentence. The other variants keep their drawing (avatar is the default).
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))
vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import { ListView } from './ListView'

afterEach(() => { cleanup() })

const items = [
  { colour: 'green', glyph: 'fa-check', name: 'The source builds' },
  { colour: 'red', glyph: 'fa-xmark', name: 'The image is not pinned' },
]

const renderList = (iconVariant?: 'avatar' | 'dot' | 'inline' | 'tile', primaryTextStrong?: boolean) => render(
  <MemoryRouter>
    <App>
      <ListView itemTemplate={{ color: { value: '{colour}' }, icon: '{glyph}', iconVariant, primaryText: '{name}', primaryTextStrong }} items={items} rowKey='inline' />
    </App>
  </MemoryRouter>,
).container

const inlineIcons = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[class*="inlineIcon"]')]

describe('iconVariant: inline', () => {
  it('draws the glyph alone, with no avatar disc and no tile', () => {
    const container = renderList('inline')
    expect(inlineIcons(container)).toHaveLength(2)
    expect(container.querySelector('.ant-avatar')).toBeNull()
    expect(container.querySelector('[class*="tile"]')).toBeNull()
  })

  it('colours each glyph with its row\'s colour, and gives the two rows two colours', () => {
    const colours = inlineIcons(renderList('inline')).map((icon) => icon.style.color)
    expect(colours.every(Boolean)).toBe(true)
    expect(new Set(colours).size).toBe(2)
  })

  it('the default stays the avatar disc', () => {
    const container = renderList()
    expect(container.querySelectorAll('.ant-avatar')).toHaveLength(2)
    expect(inlineIcons(container)).toHaveLength(0)
  })
})

describe('primaryTextStrong', () => {
  const titles = (container: HTMLElement) => [...container.querySelectorAll('[class*="metaTitle"]')]

  it('false draws the primary text at regular weight; unset and true keep it bold', () => {
    expect(titles(renderList('inline', false)).every((title) => title.className.includes('metaTitleRegular'))).toBe(true)
    cleanup()
    expect(titles(renderList('inline')).some((title) => title.className.includes('metaTitleRegular'))).toBe(false)
    cleanup()
    expect(titles(renderList('inline', true)).some((title) => title.className.includes('metaTitleRegular'))).toBe(false)
  })
})
