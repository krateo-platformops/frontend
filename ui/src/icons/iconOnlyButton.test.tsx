// @vitest-environment jsdom
// A file of its own: once the file with every icon has arrived no name is missing any more, so this needs a fresh library.
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import HeaderIconButton from '../components/HeaderIconButton/HeaderIconButton'

import { installIcons, resetIconsForTests } from './registry'

afterEach(() => { resetIconsForTests() })

describe('a button that shows only an icon', () => {
  it('has its name for screen readers while the icon is not there yet, and the same name after', async () => {
    installIcons()
    const { container } = render(<HeaderIconButton ariaLabel='Dragons' icon={['fas', 'dragon']} onClick={() => undefined} />)
    expect(container.querySelector('[data-icon-pending]')).not.toBeNull()
    const before = screen.getByRole('button', { name: 'Dragons' })
    await waitFor(() => { expect(container.querySelector('svg[data-icon]')).not.toBeNull() })
    expect(screen.getByRole('button', { name: 'Dragons' })).toBe(before)
  })
})
