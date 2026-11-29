import { Avatar, Grid } from 'antd'
import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'

import { isBuilderPath } from '../../builders/builderRegistry'
import { noteBuilderVisit } from '../../builders/builderVisit'
import { ensureBuildersLoaded } from '../../builders/clusterBuilders'
import { useConfigContext } from '../../context/ConfigContext'
import { useRoutesContext } from '../../context/RoutesContext'
import { WidgetScopeProvider } from '../../context/WidgetScopeContext'
import { documentTitleOf, useDocumentTitle } from '../../hooks/useDocumentTitle'
import { LiveRefreshFirehose } from '../../hooks/useLiveRefresh'
import { useDocumentLoadSpan } from '../../otel/useDocumentLoadSpan'
import { SignedInTransportProvider } from '../../transport/signedInTransport'
import Drawer from '../../widgets/Drawer'
import Modal from '../../widgets/Modal'
import { AgentikoProvider, AgentikoShell, AgentikoToggle } from '../Agentiko'
import Breadcrumb from '../Breadcrumb'
import CommandPalette from '../CommandPalette'
import { NotificationsBell, NotificationsDrawer, NotificationsProvider } from '../Notifications'
import SessionResumeModal from '../SessionResume'
import ThemeToggle from '../ThemeToggle'
import UserMenu from '../UserMenu'
import WidgetRenderer from '../WidgetRenderer'

import { headerContextEndpoint } from './headerContextEndpoint'
import NavRoutesPrefetch from './NavRoutesPrefetch'
import styles from './Shell.module.css'
import { ShellSlotsProvider } from './ShellSlots'
import ShellStaticPrefetch from './ShellStaticPrefetch'

/** The declarative `header-context` flex — the tenant label + project (= namespace) switcher. The
 * shell namespace is read from the INIT endpoint (nothing hardcoded). It sits in the header, and
 * below `md` at the top of the navigation drawer instead (R1: the phone header has no room). */
const HeaderContext = () => {
  const { config } = useConfigContext()
  const headerContext = headerContextEndpoint(config?.api.INIT)
  return (
    // snowplow#777: chrome is mounted ABOVE the outlet, so react-router hands it the child route's
    // params and the page's query — which header-context, tenant-chip and project-select all declare
    // nothing for and read nothing from. Scoping the tree to 'chrome' stops them entering its extras
    // envelope at all, instead of being sent and then declined (74 declines in 7 days, 33% of all
    // logged /call declines).
    <WidgetScopeProvider scope='chrome'>
      <WidgetRenderer key='header-context' widgetEndpoint={headerContext} />
    </WidgetScopeProvider>
  )
}

/** Interactive app chrome rendered in the Layout header. Mostly client-state-driven controls
 * (breadcrumb, search, notifications…), PLUS the header-context, moved from the sider into the
 * topbar per the multitenancy screenshot. */
export const HeaderChrome = () => {
  const screens = Grid.useBreakpoint()
  // `=== false`, not `!`: an unanswered media query keeps the full header.
  const narrow = screens.md === false
  const compact = screens.sm === false
  return (
    <>
      {narrow ? null : <div className={styles.headerLeft}><HeaderContext /></div>}
      {/* Agentiko is a distinct surface, not a page utility — pull its toggle out of the
          search/notifications/theme cluster and set it beside the user menu, behind a divider.
          R1: below `sm` the header cannot hold all five, so the theme toggle and the bell move into
          the account menu and search, Agentiko and the account menu stay. */}
      <div className={`${styles.headerRight} ${compact ? styles.headerRightCompact : ''}`}>
        <CommandPalette />
        {compact ? null : <><NotificationsBell /><ThemeToggle /><span className={styles.headerDivider} /></>}
        <AgentikoToggle />
        <UserMenu withPageUtilities={compact} />
      </div>
    </>
  )
}

/** Bottom-of-Sider block: the user (avatar + name from the token) above a subtle
 * build/version marker. The version is `package.json`'s `version` and the build is the
 * git short-SHA, both inlined at build time (vite.config.ts `define`) — nothing hardcoded. */
export const SiderFooter = () => {
  const { user } = JSON.parse(localStorage.getItem('K_user') || '{}') as { user?: { avatarURL?: string; displayName?: string; username?: string } }
  const name = user?.displayName || user?.username || ''
  // An empty avatarURL (a user without a photo) is no image: antd would render an empty <img> for it.
  return (
    <div className={styles.siderFooter}>
      <div className={styles.siderUser}>
        <Avatar size={30} src={user?.avatarURL || undefined}>{name.slice(0, 1).toUpperCase()}</Avatar>
        <span className={styles.siderFooterName}>{name}</span>
      </div>
      <div className={styles.siderBuild} title={`build ${__APP_VERSION__} · ${__APP_BUILD__}`}>
        build {__APP_VERSION__} · {__APP_BUILD__}
      </div>
    </div>
  )
}

/**
 * The persistent app shell, as a React Router layout route. The visible chrome is
 * the server-driven `Layout` widget loaded from config `INIT` (its Sider hosts the
 * nav Menu, its Header/Content fall back to the shell slots below). This component
 * owns only what the engine must: the auth gate, the global Drawer/Modal
 * overlays, and the shell slots the Layout widget projects — the
 * routed `<Outlet/>` and the interactive header chrome. Child routes render into
 * the Outlet, so the shell mounts once and only the content swaps on navigation.
 */
export const ShellRoute = () => {
  const { config } = useConfigContext()
  const { menuRoutes, routes } = useRoutesContext()
  const { pathname } = useLocation()
  // The browser-tab title of every page the shell serves (hooks/useDocumentTitle).
  useDocumentTitle(documentTitleOf(pathname, menuRoutes))
  const narrow = Grid.useBreakpoint().md === false
  // X5: `krateo.page.load`, once per document, measured from navigation timing and reported as soon
  // as the landing address resolves to a TEMPLATED route (useDocumentLoadSpan).
  useDocumentLoadSpan(routes, pathname)

  useEffect(() => {
    if (!localStorage.getItem('K_user')) {
      window.location.replace('/login')
    }
  }, [])

  // Said once, for what runs without a router: the author's abandoned previews are cleared then.
  const onBuilder = isBuilderPath(pathname)
  useEffect(() => {
    if (onBuilder) { noteBuilderVisit() }
  }, [onBuilder])

  // The Builders are read from the cluster AS THE SIGNED-IN PERSON, once per sign-in: the shell mounts
  // after every sign-in, and a remount with the same session is a no-op (clusterBuilders.ts).
  useEffect(() => {
    if (localStorage.getItem('K_user')) {
      void ensureBuildersLoaded(config)
    }
  }, [config])

  return (
    // THE ONLY PLACE the signed-in transport is provided (transport/widgetTransport.ts). Every
    // widget read, write and stream below carries the session's bearer because it is inside this;
    // everything outside it — a public page, above all — falls through to the anonymous default
    // and cannot reach the token. It also holds the telemetry credential while the shell is up.
    <SignedInTransportProvider>
      {/* The SSE firehose into the live-refresh registry (dormant: LIVE_REFRESH_FIREHOSE_ENABLED).
          Here, below the provider, because it streams with the session's bearer. */}
      <LiveRefreshFirehose />
      <ShellSlotsProvider value={{
        // The routed page owns the route's inputs again (see the 'chrome' scope on the shell below).
        content: <><Breadcrumb className={styles.contentCrumb} /><WidgetScopeProvider scope='page'><Outlet /></WidgetScopeProvider></>,
        header: <HeaderChrome />,
        routeKey: pathname,
        siderFooter: <SiderFooter />,
        // R1: below `md` the Sider is the navigation drawer, and the header-context moves to its top.
        siderHeader: narrow ? <div className={styles.siderScope}><HeaderContext /></div> : undefined,
      }}
      >
        <NotificationsProvider>
          <AgentikoProvider>
            <AgentikoShell>
              {/* The INIT Layout and everything it draws around the page (sider, nav, theme, header)
                  is chrome, mounted at the root layout, which owns no route inputs (snowplow#777).
                  In the default 'page' scope its extras carried the page's params and query, so a
                  scope change (`?projects=`) or a navigation between routes with different params
                  re-keyed it: the whole shell dropped to <WidgetLoading/> and remounted, header,
                  picker and focus included. Only the routed content (the `content` slot above)
                  is page. */}
              <WidgetScopeProvider scope='chrome'>
                {/* The route map, read in parallel with INIT rather than after the sider renders. */}
                <NavRoutesPrefetch />
                {/* The header-context, whose endpoint config alone gives, read at mount too. */}
                <ShellStaticPrefetch />
                <WidgetRenderer key='shell' widgetEndpoint={config!.api.INIT} />
              </WidgetScopeProvider>
            </AgentikoShell>
            <Drawer />
            <Modal />
            <SessionResumeModal />
            {/* Rendered here (not in the header chrome) so the server-driven Layout widget's
                remounts never tear it down — the header only carries the bell. */}
            <NotificationsDrawer />
          </AgentikoProvider>
        </NotificationsProvider>
      </ShellSlotsProvider>
    </SignedInTransportProvider>
  )
}

export default ShellRoute
