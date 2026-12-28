// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FontAwesomeIcon } from './FontAwesomeIcon'
import { everyIconLoaded, installIcons, resetIconsForTests } from './registry'

// The file with every icon cannot be had (the network, a file a roll took away).
vi.mock('./allIcons', () => { throw new Error('Failed to fetch dynamically imported module') })

afterEach(() => { resetIconsForTests() })

describe('the file with every icon cannot be fetched', () => {
  it('leaves the icon\'s place empty and its size kept, with no error thrown into the page', async () => {
    installIcons()
    const errors: unknown[] = []
    const onError = (event: PromiseRejectionEvent) => { errors.push(event.reason) }
    window.addEventListener('unhandledrejection', onError)
    const { container } = render(<FontAwesomeIcon fixedWidth icon={['fas', 'dragon']} />)
    await new Promise((resolve) => setTimeout(resolve, 150))
    window.removeEventListener('unhandledrejection', onError)
    const box = container.querySelector('[data-icon-pending]') as HTMLElement
    expect(box).not.toBeNull()
    expect(box.style.width).toBe('1.25em')
    expect(container.querySelector('svg')).toBeNull()
    expect(everyIconLoaded()).toBe(false)
    expect(errors).toEqual([])
    await waitFor(() => { expect(container.querySelector('[data-icon-pending]')).not.toBeNull() })
  })
})
