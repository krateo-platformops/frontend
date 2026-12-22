// @vitest-environment jsdom
/**
 * In a narrow header the Agentiko button is the mark alone. It is then named by a tooltip and an accessible name (the brand,
 * and why it is dim when it is); in a wide one it keeps its words and gets neither.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setViewportWidth } from '../../test/viewportWidth'
import { HeaderIconsProvider } from '../Shell/ShellSlots'

vi.mock('./AgentikoProvider', () => ({ useAgentiko: vi.fn() }))

import { useAgentiko } from './AgentikoProvider'
import AgentikoToggle from './AgentikoToggle'

const state = (extra: object) => {
  setViewportWidth(1240)
  vi.mocked(useAgentiko).mockReturnValue({ availability: undefined, checking: false, licensed: true, open: false, reachable: true, streaming: false, toggle: vi.fn(), ...extra } as never)
}

afterEach(() => { cleanup() })

describe('the Agentiko toggle as an icon', () => {
  it('names itself by tooltip and accessible name when the header is narrow', () => {
    state({})
    render(<HeaderIconsProvider value><AgentikoToggle /></HeaderIconsProvider>)
    const button = screen.getByRole('button', { name: 'Agentiko' })
    expect(button.getAttribute('title')).toBe('Agentiko')
    expect(button.getAttribute('aria-label')).toBe('Agentiko')
  })

  it('says why it is dim, in the same name', () => {
    state({ reachable: false })
    render(<HeaderIconsProvider value><AgentikoToggle /></HeaderIconsProvider>)
    expect(screen.getByRole('button').getAttribute('aria-label')).toMatch(/^Agentiko, /)
  })

  it('CONTROL: in a wide header it has no tooltip and no label of its own', () => {
    state({})
    render(<AgentikoToggle />)
    const button = screen.getByRole('button', { name: /Agentiko/ })
    expect(button.hasAttribute('title')).toBe(false)
    expect(button.hasAttribute('aria-label')).toBe(false)
  })
})
