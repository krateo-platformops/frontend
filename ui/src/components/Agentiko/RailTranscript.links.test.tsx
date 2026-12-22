// @vitest-environment jsdom
/**
 * A link the agent writes in its markdown answer (SafeMarkdown) behaves like the rail's other links: an in-app path opens
 * in this tab through the router, an external URL in a new tab.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type * as ConfigContextModule from '../../context/ConfigContext'

import { MessageBubble } from './RailTranscript'
import type { AgentikoMessage } from './types'

vi.mock('../../context/ConfigContext', async (importOriginal) => ({
  ...(await importOriginal<typeof ConfigContextModule>()),
  useConfigContext: () => ({ config: { api: {} } }),
}))

afterEach(cleanup)

const answer: AgentikoMessage = {
  createdAt: 1,
  id: 'a1',
  role: 'assistant',
  text: 'See [the composition](/compositions/demo/vm-1) or [the docs](https://docs.krateo.io/x).',
}

describe('MessageBubble markdown links', () => {
  it('opens an in-app link in this tab and an external one in a new tab', () => {
    render(<MemoryRouter><MessageBubble message={answer} onRetryClaims={() => undefined} streaming={false} /></MemoryRouter>)
    const internal = screen.getByRole('link', { name: 'the composition' })
    expect(internal.getAttribute('href')).toBe('/compositions/demo/vm-1')
    expect(internal.getAttribute('target')).toBeNull()
    const external = screen.getByRole('link', { name: 'the docs' })
    expect(external.getAttribute('target')).toBe('_blank')
    expect(external.getAttribute('rel')).toBe('noopener noreferrer')
  })
})
