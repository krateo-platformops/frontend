// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import UserAvatar from './UserAvatar'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  vi.stubGlobal('ResizeObserver', class { disconnect = noop; observe = noop; unobserve = noop })
})

afterEach(cleanup)

describe('UserAvatar', () => {
  it('shows the initials, sized to a pixel-sized avatar', () => {
    render(<UserAvatar name='Ada Admin' size={200} />)
    expect(screen.getByText('AA').style.fontSize).toBe('80px')
  })

  it('leaves antd\'s own size for a named size', () => {
    render(<UserAvatar name='Ada Admin' />)
    expect(screen.getByText('AA').style.fontSize).toBe('')
  })

  it('an empty photo address is no photo', () => {
    const { container } = render(<UserAvatar name='tess' src='' />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('T')).toBeTruthy()
  })

  it('a photo on its own is named after the person', () => {
    render(<UserAvatar name='Ada Admin' src='https://example.test/a.png' />)
    expect(screen.getByRole('img', { name: 'Ada Admin' })).toBeTruthy()
  })

  it('a photo beside the name is decoration: an empty alt, never a missing one', () => {
    const { container } = render(<UserAvatar decorative name='Ada Admin' src='https://example.test/a.png' />)
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('')
    expect(screen.queryByRole('img')).toBeNull()
  })
})
