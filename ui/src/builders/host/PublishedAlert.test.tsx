// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import * as state from '../../components/Agentiko/changeRequestState'
import { RoutesContext, type RoutesContextType } from '../../context/RoutesContext'

import PublishedAlert, { type PublishedAnswer } from './PublishedAlert'

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const landed: PublishedAnswer = { deepLink: 'https://git.example.com/acme/demo/compare/main...builder/demo', denial: null }

const draw = (paths: string[] | null, draftKind = 'blueprint', published: PublishedAnswer = landed, denied: string[] = []) => render(
  <MemoryRouter>
    {paths === null
      ? <PublishedAlert draftKind={draftKind} onClose={() => undefined} published={published} />
      : (
        <RoutesContext.Provider value={{ deniedRoutes: denied.map((path) => ({ path, title: path })), menuRoutes: paths.map((path) => ({ path, resourceRefId: path })) } as unknown as RoutesContextType}>
          <PublishedAlert draftKind={draftKind} onClose={() => undefined} published={published} />
        </RoutesContext.Provider>
      )}
  </MemoryRouter>,
)

describe('PublishedAlert — what happens after a publish', () => {
  it('says onboarding comes once the change request merges, when the person can open it, and offers no link yet', () => {
    draw(['/blueprints', '/blueprints/onboard'])
    const step = screen.getByTestId('builder-next-step')
    expect(step.textContent).toBe('Once the change request merges, onboard the blueprint to approve it here.')
    expect(step.querySelector('a')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Onboard' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Open change request' })).toBeTruthy()
  })

  it('does not point at a page the identity was refused', () => {
    draw(['/blueprints', '/blueprints/onboard'], 'blueprint', landed, ['/blueprints/onboard'])
    expect(screen.getByTestId('builder-next-step').textContent).toContain('appears on Blueprints')
  })

  it('says the blueprint appears on Blueprints when onboarding is not in their navigation', () => {
    draw(['/blueprints'])
    expect(screen.getByTestId('builder-next-step').textContent).toContain('appears on Blueprints')
    expect(screen.queryByRole('link', { name: 'Open Blueprints' })).toBeNull()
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

  describe('once the platform reports the merge', () => {
    const claim = { namespace: 'demo', publishName: 'publish-demo' }
    const drawMerged = (paths: string[]) => render(
      <MemoryRouter>
        <RoutesContext.Provider value={{ deniedRoutes: [], menuRoutes: paths.map((path) => ({ path, resourceRefId: path })) } as unknown as RoutesContextType}>
          <PublishedAlert delays={{ first: 5, max: 5 }} draftKind='blueprint' onClose={() => undefined} published={{ ...landed, claim }} />
        </RoutesContext.Provider>
      </MemoryRouter>,
    )

    it('keeps saying "once it merges", with no link, while the request is open or unreadable', async () => {
      const read = vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('open')
      drawMerged(['/blueprints', '/blueprints/onboard'])
      await waitFor(() => { expect(read).toHaveBeenCalled() })
      expect(screen.getByTestId('builder-next-step').textContent).toContain('Once the change request merges')
      expect(screen.queryByRole('link', { name: 'Onboard' })).toBeNull()
    })

    it('offers the one next step as a link once the request merged, and stops polling', async () => {
      const read = vi.spyOn(state, 'readChangeRequestState').mockResolvedValueOnce('open').mockResolvedValue('merged')
      drawMerged(['/blueprints', '/blueprints/onboard'])
      const link = await screen.findByRole('link', { name: 'Onboard' })
      expect(link.getAttribute('href')).toBe('/blueprints/onboard')
      expect(screen.getByText('Published — the change request merged.')).toBeTruthy()
      expect(screen.queryByText('Published — the change request is open for review.')).toBeNull()
      expect(screen.getByTestId('builder-next-step').textContent).toBe('Onboard the blueprint to approve it here. Onboard')
      const calls = read.mock.calls.length
      await new Promise((resolve) => { setTimeout(resolve, 40) })
      expect(read.mock.calls.length).toBe(calls)
    })

    it('links to Blueprints when onboarding is not theirs, and never to a page outside their navigation', async () => {
      vi.spyOn(state, 'readChangeRequestState').mockResolvedValue('merged')
      drawMerged(['/blueprints'])
      expect((await screen.findByRole('link', { name: 'Open Blueprints' })).getAttribute('href')).toBe('/blueprints')
      cleanup()
      drawMerged(['/dashboard'])
      await new Promise((resolve) => { setTimeout(resolve, 30) })
      expect(screen.queryByTestId('builder-next-step')).toBeNull()
    })
  })
})
