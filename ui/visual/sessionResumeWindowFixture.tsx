import { useEffect, useLayoutEffect } from 'react'

import SessionResumeModal from '../src/components/SessionResume/SessionResumeModal'
import { ConfigContext } from '../src/context/ConfigContext'
import { registerLeaveEntry } from '../src/utils/leaveGuard'
import { __resetSessionResume, raiseSessionExpired } from '../src/utils/sessionResume'

import { config, type Fixtures } from './harness'

/**
 * `?fixture=session-resume-window&state=waiting|blocked|closed|second-step[&dirty=1]`: the session dialog of an install whose only way in is a
 * redirect method (one SSO button), with the browser's `window.open` and authn stood in for. sessionResumeWindow.spec.ts presses the button
 * and drives the window: `window.__resumeWindow` is the stand-in window, and `window.__resumeAnswer` is what authn answers to the exchange.
 * `dirty=1` has a form with changes open on the page (what the redirect would lose is then said).
 */
const SSO = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth' },
  graphics: { backgroundColor: '#24292e', displayName: 'Sign in with SSO', icon: 'fa-github', textColor: '#ffffff' },
  kind: 'oidc',
  name: 'sso',
  path: '/oidc/grant',
}

interface Probe extends Window {
  __resumeAnswer?: { body: unknown; status: number }
  __resumeWindow?: { close: () => void; closed: boolean; focus: () => void; location: { href: string } }
}

const addressOf = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  return input instanceof URL ? input.href : input.url
}

const Scene = ({ dirty, state }: { dirty: boolean; state: string }) => {
  useLayoutEffect(() => {
    const probe = window as Probe
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 'expired', data: null, groups: [], user: { avatarURL: '', displayName: 'Jordan Lee', username: 'jordan' } }))
    probe.__resumeAnswer = { body: {}, status: 401 }
    probe.__resumeWindow = { close: () => undefined, closed: false, focus: () => undefined, location: { href: '' } }
    window.open = () => (state === 'blocked' ? null : (probe.__resumeWindow as unknown as Window))
    window.fetch = (input: RequestInfo | URL) => {
      const url = addressOf(input)
      return Promise.resolve(new Response(JSON.stringify(url.endsWith('/strategies') ? [SSO] : probe.__resumeAnswer?.body), { status: url.endsWith('/strategies') ? 200 : (probe.__resumeAnswer?.status ?? 401) }))
    }
  }, [state])
  useEffect(() => {
    __resetSessionResume()
    const unregister = dirty ? registerLeaveEntry({ changed: () => 2, name: () => undefined, saveDraft: undefined, scope: 'page', verb: () => 'create' }) : undefined
    void raiseSessionExpired()
    return () => { unregister?.() }
  }, [dirty])
  return <SessionResumeModal />
}

export const fixtures: Fixtures = {
  'session-resume-window': (params) => (
    <ConfigContext.Provider value={{ config: { ...config, api: { ...config.api, AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false, refetch: (() => Promise.resolve(undefined)) as never }}>
      <Scene dirty={params.get('dirty') === '1'} state={params.get('state') ?? 'waiting'} />
    </ConfigContext.Provider>
  ),
}
export const followsLang = ['session-resume-window']
export const pageFixtures = ['session-resume-window']
