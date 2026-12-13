// @vitest-environment jsdom
/**
 * Stacked credential forms say which account each is for (portal design-system audit, 2026-12, P3):
 * the card showed "Sign in", then a second identical Username / Password pair under it with a different
 * button and nothing between them. With more than one credential form each is titled by its strategy and
 * an "or" sits between them; with one, the card's own title is enough.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { AuthModeType } from '../Login.types'

import AuthMethods from './AuthMethods'

vi.mock('../../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const graphics = (displayName: string) => ({ backgroundColor: '#fff', displayName, icon: 'fa-user', textColor: '#000' })

const BASIC: AuthModeType = { kind: 'basic', name: '', path: '/basic/login' }
const CORP: AuthModeType = { graphics: graphics('Corporate directory'), kind: 'ldap', name: 'corp', path: '/ldap/login' }
const PARTNERS: AuthModeType = { graphics: graphics('Partner directory'), kind: 'ldap', name: 'partners', path: '/ldap/login' }
const GITHUB: AuthModeType = { graphics: graphics('GitHub'), kind: 'github', name: 'gh', path: '/github/login' }

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(cleanup)

const show = (methods: AuthModeType[], headingLevel?: 2 | 3) => render(<AuthMethods headingLevel={headingLevel} isLoading={false} methods={methods} onCredentialSubmit={() => undefined} />)

describe('AuthMethods — several credential forms', () => {
  it('titles each form by its strategy, and names each form region by its title', () => {
    show([BASIC, CORP, PARTNERS])
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Platform account', 'Corporate directory', 'Partner directory'])
    const corp = screen.getByRole('region', { name: 'Corporate directory' })
    expect(within(corp).getByLabelText('Username')).toBeTruthy()
  })

  it('puts an "or" between the forms, as it does before a social method', () => {
    const { container } = show([BASIC, CORP, GITHUB])
    expect(container.querySelectorAll('.ant-divider')).toHaveLength(2)
  })

  it('draws the headings one level under a dialog title when asked', () => {
    show([BASIC, CORP], 3)
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
  })
})

describe('AuthMethods — one credential form', () => {
  it('adds no heading: the card\'s own title says what it is', () => {
    show([BASIC, GITHUB])
    expect(screen.queryAllByRole('heading')).toHaveLength(0)
  })
})
