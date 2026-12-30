// @vitest-environment jsdom
/**
 * `graphics.displayNameKey` (authn, optional, passed through only when set) names a frontend catalog
 * key; `graphics.displayName` stays the literal fallback. The label goes through the existing resolver
 * (locale catalog, then EN, then the literal), on the social button and on an LDAP form's button.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../../i18n'
import type { AuthModeType } from '../Login.types'
import LoginForm from '../LoginForm/LoginForm'

import SocialLogin from './SocialLogin'

vi.mock('../../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

beforeAll(() => {
  // antd's Form (the LDAP button) needs matchMedia; jsdom has none.
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

const KEY = 'app.auth.social-login.krateo-account'

const oidc = (graphics: Partial<NonNullable<AuthModeType['graphics']>> | null): AuthModeType => ({
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth' },
  ...(graphics === null ? {} : { graphics: { backgroundColor: '#000', displayName: 'Parent SSO', icon: 'fa-key', textColor: '#fff', ...graphics } }),
  kind: 'oidc',
  name: 'parent-sso',
  path: '/oidc/parent-sso',
})

const ldap = (graphics: Partial<NonNullable<AuthModeType['graphics']>> | null): AuthModeType => ({
  ...(graphics === null ? {} : { graphics: { backgroundColor: '#000', displayName: 'Corp LDAP', icon: 'fa-key', textColor: '#fff', ...graphics } }),
  kind: 'ldap',
  name: 'corp',
  path: '/ldap/login',
})

const buttonText = () => screen.getByRole('button').textContent

afterEach(async () => {
  cleanup()
  await setLocale('en')
})

describe('social button label', () => {
  it('a known key gives the catalog text in English', async () => {
    await setLocale('en')
    render(<SocialLogin method={oidc({ displayNameKey: KEY })} />)
    expect(buttonText()).toBe('Sign in with your Krateo account')
  })

  it('and in Italian', async () => {
    await setLocale('it')
    render(<SocialLogin method={oidc({ displayNameKey: KEY })} />)
    expect(buttonText()).toBe('Accedi con il tuo account Krateo')
  })

  it('an unknown key gives the displayName literal', () => {
    render(<SocialLogin method={oidc({ displayNameKey: 'app.auth.social-login.no-such-key' })} />)
    expect(buttonText()).toBe('Parent SSO')
  })

  it('no key is today\'s behaviour: the displayName as written, whatever the locale', async () => {
    await setLocale('it')
    render(<SocialLogin method={oidc({})} />)
    expect(buttonText()).toBe('Parent SSO')
  })

  it('an empty key is no key', () => {
    render(<SocialLogin method={oidc({ displayNameKey: '' })} />)
    expect(buttonText()).toBe('Parent SSO')
  })

  describe('a key whose message takes a value', () => {
    const WITH = 'app.auth.social-login.sign-in-with'

    it.each([['en', 'Sign in with Acme'], ['it', 'Accedi con Acme']] as const)('%s: the value stands in the sentence', async (locale, text) => {
      await setLocale(locale)
      render(<SocialLogin method={oidc({ displayNameKey: WITH, displayNameParams: { name: 'Acme' } })} />)
      expect(buttonText()).toBe(text)
    })

    it.each([
      ['en', 'no values at all', undefined],
      ['it', 'no values at all', undefined],
      ['en', 'values without the one it needs', { other: 'Acme' }],
      ['it', 'values without the one it needs', { other: 'Acme' }],
    ] as const)('%s, %s: the displayName, never a sentence with a hole', async (locale, _what, displayNameParams) => {
      await setLocale(locale)
      render(<SocialLogin method={oidc({ displayNameKey: WITH, displayNameParams })} />)
      expect(buttonText()).toBe('Parent SSO')
    })

    it('values with an unknown key, or with no key: the displayName', () => {
      render(<SocialLogin method={oidc({ displayNameKey: 'app.auth.social-login.no-such-key', displayNameParams: { name: 'Acme' } })} />)
      expect(buttonText()).toBe('Parent SSO')
      cleanup()
      render(<SocialLogin method={oidc({ displayNameParams: { name: 'Acme' } })} />)
      expect(buttonText()).toBe('Parent SSO')
    })

    it('values a message does not take change nothing', () => {
      render(<SocialLogin method={oidc({ displayNameKey: KEY, displayNameParams: { name: 'Acme' } })} />)
      expect(buttonText()).toBe('Sign in with your Krateo account')
    })
  })

  it('the visibility rule is unchanged: no displayName, no button, even with a key', () => {
    const { container } = render(<SocialLogin method={oidc({ displayName: '', displayNameKey: KEY })} />)
    expect(container.querySelector('button')).toBeNull()
    cleanup()
    const noGraphics = render(<SocialLogin method={oidc(null)} />)
    expect(noGraphics.container.querySelector('button')).toBeNull()
  })
})

describe('LDAP form button label', () => {
  const submitLabel = () => document.querySelector('button[type="submit"]')?.textContent

  it('a known key gives the catalog text, in EN and in IT', async () => {
    render(<LoginForm isLoading={false} method={ldap({ displayNameKey: KEY })} onSubmit={vi.fn()} />)
    expect(submitLabel()).toBe('Sign in with your Krateo account')
    cleanup()
    await setLocale('it')
    render(<LoginForm isLoading={false} method={ldap({ displayNameKey: KEY })} onSubmit={vi.fn()} />)
    expect(submitLabel()).toBe('Accedi con il tuo account Krateo')
  })

  it('an unknown key gives the displayName; no key is as before; neither keeps the default title', () => {
    render(<LoginForm isLoading={false} method={ldap({ displayNameKey: 'app.nope' })} onSubmit={vi.fn()} />)
    expect(submitLabel()).toBe('Corp LDAP')
    cleanup()
    render(<LoginForm isLoading={false} method={ldap({})} onSubmit={vi.fn()} />)
    expect(submitLabel()).toBe('Corp LDAP')
    cleanup()
    render(<LoginForm isLoading={false} method={ldap({ displayName: '', displayNameKey: 'app.nope' })} onSubmit={vi.fn()} />)
    expect(submitLabel()).toBe('LDAP sign in')
  })
})
