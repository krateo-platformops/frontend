// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { RoutesContext, type RoutesContextType } from '../../context/RoutesContext'

import PublishedAlert from './PublishedAlert'

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
})
afterEach(cleanup)

const landed: { deepLink: string | null; denial: string | null } = { deepLink: 'https://git.example.com/acme/demo/compare/main...builder/demo', denial: null }

const draw = (paths: string[] | null, draftKind = 'blueprint', published = landed) => render(
  <MemoryRouter>
    {paths === null
      ? <PublishedAlert draftKind={draftKind} onClose={() => undefined} published={published} />
      : (
        <RoutesContext.Provider value={{ menuRoutes: paths.map((path) => ({ path, resourceRefId: path })) } as unknown as RoutesContextType}>
          <PublishedAlert draftKind={draftKind} onClose={() => undefined} published={published} />
        </RoutesContext.Provider>
      )}
  </MemoryRouter>,
)

describe('PublishedAlert — the one step after a publish', () => {
  it('links to onboarding, said as "once the change request merges", when the person can open it', () => {
    draw(['/blueprints', '/blueprints/onboard'])
    const step = screen.getByTestId('builder-next-step')
    expect(step.textContent).toContain('Once the change request merges')
    expect(screen.getByRole('link', { name: 'Onboard' }).getAttribute('href')).toBe('/blueprints/onboard')
    expect(screen.getByRole('link', { name: 'Open change request' })).toBeTruthy()
  })

  it('links to Blueprints when onboarding is not in their navigation', () => {
    draw(['/blueprints'])
    expect(screen.getByRole('link', { name: 'Open Blueprints' }).getAttribute('href')).toBe('/blueprints')
    expect(screen.queryByRole('link', { name: 'Onboard' })).toBeNull()
  })

  it('names no step when neither page is theirs to open, or with no routes at all', () => {
    draw(['/dashboard'])
    expect(screen.queryByTestId('builder-next-step')).toBeNull()
    cleanup()
    draw(null)
    expect(screen.queryByTestId('builder-next-step')).toBeNull()
    expect(screen.getByText('Published — the change request is open for review.')).toBeTruthy()
  })

  it('names no step after a refusal, nor for a page draft', () => {
    draw(['/blueprints/onboard'], 'blueprint', { deepLink: null, denial: 'Not published — nothing was written.' })
    expect(screen.queryByTestId('builder-next-step')).toBeNull()
    cleanup()
    draw(['/blueprints/onboard'], 'page')
    expect(screen.queryByTestId('builder-next-step')).toBeNull()
  })
})
