import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { AgentikoProvider, AgentikoShell, AgentikoToggle } from '../src/components/Agentiko'
import { AgentikoCreditStateContext } from '../src/components/Agentiko/licence'
import { ConfigContext, type Config } from '../src/context/ConfigContext'
import Login from '../src/pages/Login'
import Layout from '../src/widgets/Layout/Layout'

import { config, type Fixtures, params } from './harness'

/**
 * `?fixture=app-shell`: the app shell's Layout widget as the portal chart declares it — a 236px
 * Sider with the brand in `sider.header`, the compact glyph in `sider.collapsedHeader`, the nav Menu
 * as its content, and a top bar. Its child widgets are fetched by reference, as in the app;
 * sidebar.spec.ts serves them by mock (the nav entries are the portal's pages, grouped by their
 * `krateo.io/nav-group`) and measures the rail: the 64px header band level with the top bar, the
 * one left edge at x = 24, 36px rows, the 16px gap, and the 80px collapsed rail.
 */
const shellRef = (id: string, resource: string) => ({
  allowed: true,
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  id,
  name: id,
  namespace: 'krateo-system',
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${id}&namespace=krateo-system`,
  resource,
  verb: 'GET',
})
const appShell = () => (
  <div style={{ height: 720 }}>
    <Layout
      resourcesRefs={{ items: [shellRef('brand', 'images'), shellRef('glyph', 'images'), shellRef('nav', 'menus'), shellRef('top-bar', 'paragraphs')] } as never}
      uid='fixture-shell'
      widgetData={{ hasSider: true, header: 'top-bar', sider: { collapsedHeader: 'glyph', header: 'brand', resourceRefId: 'nav', width: 236 } }}
    />
  </div>
)
/**
 * `?fixture=login`: the sign-in page as an install that names itself and links an access request
 * sees it. Its /strategies (and the sign-in call, for the error state) are served by login.spec.ts.
 * The page fills the viewport, so this fixture is drawn without the case's padding.
 */
const loginConfig = { ...config, login: { installationName: 'demo-platform', requestAccountUrl: 'https://example.com/request-access' } } as Config
const login = () => (
  <ConfigContext.Provider value={{ config: loginConfig, isLoading: false, refetch: (() => Promise.resolve(undefined)) as never }}>
    <Login />
  </ConfigContext.Provider>
)
/**
 * `?fixture=agentiko-rail`: the real Agentiko provider and shell around a page with one
 * "Ask Agentiko →" link, which navigates with `?ask=` exactly as the widget buttons do, and the
 * header's Agentiko toggle, which opens the rail with no turn in flight. The agent's
 * endpoint is served by agentikoRail.spec.ts (the probe answers; a turn stays in flight), so the
 * rail opens and streams as it does on a live install. `&badge=…` sets AGENTIKO_RAIL_BADGE.
 * `&notice-en=…` and `&notice-it=…` set the chat notice (`agentikoNotice`), `&credit=trial` shows the credit notice too, and `&lang=it` draws
 * the Italian catalog. agentikoNotice.spec.ts measures them.
 */
const noticeParams = params.has('notice-en') || params.has('notice-it')
  ? { agentikoNotice: { en: params.get('notice-en') ?? undefined, it: params.get('notice-it') ?? undefined } }
  : {}
const agentikoConfig = {
  ...config,
  api: { ...config.api, AGENTIKO_API_BASE_URL: '/agentiko-a2a/', AGENTIKO_RAIL_BADGE: params.get('badge') ?? undefined },
  ...noticeParams,
} as Config
/** `&credit=trial`: the rail reads a used-up trial credit (the notice above the message box), as the provider would hand it on after the read. */
const CreditOverride = ({ children }: { children: ReactNode }) => (params.get('credit') === 'trial'
  ? <AgentikoCreditStateContext.Provider value={{ credit: { allowanceUsd: '7.50', kind: 'trial_exhausted' }, phase: 'trial' }}>{children}</AgentikoCreditStateContext.Provider>
  : <>{children}</>)
const agentikoRail = () => (
  <ConfigContext.Provider value={{ config: agentikoConfig, isLoading: false, refetch: (() => Promise.resolve(undefined)) as never }}>
    <AgentikoProvider>
      <CreditOverride>
        <AgentikoShell>
          <div style={{ padding: 'var(--spacing-md)' }}>
            <Link to='?ask=Investigate%20the%20firing%20alert'>Ask Agentiko →</Link>
            <AgentikoToggle />
          </div>
        </AgentikoShell>
      </CreditOverride>
    </AgentikoProvider>
  </ConfigContext.Provider>
)

export const fixtures: Fixtures = {
  'agentiko-rail': agentikoRail,
  'app-shell': appShell,
  login,
}

/** Drawn full-viewport, as the app's own `.app` does, with no case padding. */
export const followsLang = ['agentiko-rail']
export const pageFixtures = ['agentiko-rail', 'login']
