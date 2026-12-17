import type { ReactNode } from 'react'

import type { Config } from '../src/context/ConfigContext'

/**
 * What every fixture module shares. A module `visual/<name>Fixture.tsx` exports `fixtures`: its `?fixture=` names, each
 * a function of the page's query string. main.tsx collects them (import.meta.glob), so a new fixture adds a file and
 * leaves main.tsx alone. A module may also export `pageFixtures` (names drawn full-viewport, with no case padding) and
 * `followsLang` (names whose words and dates follow `lang=it`, so the viewer's locale is switched before drawing).
 */
export type Fixtures = Record<string, (params: URLSearchParams) => ReactNode>

export const params = new URLSearchParams(window.location.search)

/** The app's config, static: nothing here reads the network (SNOWPLOW_API_BASE_URL points at a port that refuses). */
export const config = {
  api: { AUTHN_API_BASE_URL: '', EVENTS_API_BASE_URL: '', EVENTS_PUSH_API_BASE_URL: '', INIT: '', SNOWPLOW_API_BASE_URL: 'http://127.0.0.1:9', TERMINAL_SOCKET_URL: '' },
  params: { DELAY_SAVE_NOTIFICATION: '0', FRONTEND_NAMESPACE: 'krateo-system' },
} as unknown as Config

/** A resourcesRefs entry for a Button the spec serves by mock (see layout.spec.ts). */
export const buttonRef = (id: string) => ({
  allowed: true,
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  id,
  name: id,
  namespace: 'krateo-system',
  path: `/call?resource=buttons&apiVersion=widgets.templates.krateo.io/v1beta1&name=${id}&namespace=krateo-system`,
  resource: 'buttons',
  verb: 'GET',
})
