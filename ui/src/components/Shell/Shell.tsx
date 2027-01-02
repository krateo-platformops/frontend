import { Grid } from 'antd'
import { useEffect, useId } from 'react'
import { Link, Outlet, useLocation } from 'react-router'

import { isBuilderPath } from '../../builders/builderRegistry'
import { noteBuilderVisit } from '../../builders/builderVisit'
import { ensureBuildersLoaded } from '../../builders/clusterBuilders'
import { ChromeSlotProvider } from '../../context/ChromeSlotContext'
import { useConfigContext } from '../../context/ConfigContext'
import { PageScopeProvider, usePageScopeIgnored } from '../../context/PageScopeContext'
import { homeRoute } from '../../context/routePath'
import { useRoutesContext } from '../../context/RoutesContext'
import { FrameStaleLine, FrameStaleScope } from '../../context/StaleNoteContext'
import { WidgetScopeProvider } from '../../context/WidgetScopeContext'
import { documentTitleOf, useDocumentTitle } from '../../hooks/useDocumentTitle'
import { LiveRefreshFirehose } from '../../hooks/useLiveRefresh'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { useTranslation } from '../../i18n'
import { LocaleBoot } from '../../i18n/LocaleBoot'
import { useDocumentLoadSpan } from '../../otel/useDocumentLoadSpan'
import StepUpNoticeHost from '../../stepup/StepUpNoticeHost'
import { SignedInTransportProvider } from '../../transport/signedInTransport'
import { carryScopeParams } from '../../utils/navigation'
import Drawer from '../../widgets/Drawer'
import Modal from '../../widgets/Modal'
import { AgentikoProvider, AgentikoShell, AgentikoToggle } from '../Agentiko'
import Breadcrumb from '../Breadcrumb'
import CommandPalette from '../CommandPalette'
import LeaveGuard from '../LeaveGuard'
import { NotificationsBell, NotificationsDrawer, NotificationsProvider } from '../Notifications'
import SessionResumeModal from '../SessionResume'
import ThemeToggle from '../ThemeToggle'
import UserMenu from '../UserMenu'
import WidgetRenderer from '../WidgetRenderer'

import NavRoutesPrefetch from './NavRoutesPrefetch'
import styles from './Shell.module.css'
import { HeaderIconsProvider, ShellSlotsProvider, useHeaderContextEndpoint } from './ShellSlots'
import SignedInNote from './SignedInNote'
import { useRouteFocus } from './useRouteFocus'
import VerifiedNote from './VerifiedNote'

/** The widget the app-shell Layout declares for the header's context slot (its `headerContext`
 * field) — the tenant label + project (= namespace) switcher in the portal. Its endpoint comes from
 * the Layout's resolved resourcesRefs, nothing built in code. It sits in the header, and below `md`
 * at the top of the navigation drawer instead (R1: the phone header has no room). */
// The widths of the header's own box (what the window leaves after the sider and the Agentiko panel) below which
// it gives up room: search and Agentiko become icons, and, narrower still, the bell and the theme switch
// move into the account menu, as on a phone.
const HEADER_ICONS_BELOW = 720
const HEADER_COMPACT_BELOW = 520

const HeaderContext = () => {
  const { t } = useTranslation()
  const headerContext = useHeaderContextEndpoint()
  const scopeIgnored = usePageScopeIgnored()
  const reasonId = useId()
  if (!headerContext) { return null }
  const picker = (
    // snowplow#777: chrome is mounted ABOVE the outlet, so react-router hands it the child route's
    // params and the page's query — which header-context, tenant-chip and project-select all declare
    // nothing for and read nothing from. Scoping the tree to 'chrome' stops them entering its extras
    // envelope at all, instead of being sent and then declined (74 declines in 7 days, 33% of all
    // logged /call declines).
    <WidgetScopeProvider scope='chrome'>
      <ChromeSlotProvider>
        <WidgetRenderer key='header-context' widgetEndpoint={headerContext} />
      </ChromeSlotProvider>
    </WidgetScopeProvider>
  )
  // A page that ignores the scope (`krateo.io/scope-ignored`): the picker stays in place but cannot be used
  // (`inert`: no focus, no clicks, out of the accessibility tree), and the reason is plain text beside it, so
  // nobody changes a selection that this page would not honour.
  if (!scopeIgnored) { return picker }
  return (
    <div aria-describedby={reasonId} className={styles.scopeIgnored} data-testid='header-scope-ignored' role='group'>
      <div aria-disabled className={styles.scopeIgnoredPicker} inert>{picker}</div>
      <span className={styles.scopeIgnoredReason} id={reasonId}>{t('app.shell.scope.ignored')}</span>
    </div>
  )
}

/** Interactive app chrome rendered in the Layout header. Mostly client-state-driven controls
 * (breadcrumb, search, notifications…), PLUS the header-context, moved from the sider into the
 * topbar per the multitenancy screenshot. */
export const HeaderChrome = () => {
  const screens = Grid.useBreakpoint()
  // The header follows the width IT has, not the window's: an open Agentiko panel with its conversation
  // list leaves the page ~400 px in a 1240 px window, and the window's breakpoints never see that.
  const { ref, width } = useMeasuredWidth<HTMLDivElement>()
  // `=== false`, not `!`: an unanswered media query keeps the full header. A width not yet measured (0) likewise.
  const narrow = screens.md === false
  const phone = screens.sm === false
  const compact = phone || (width > 0 && width < HEADER_COMPACT_BELOW)
  // On a real phone the label stays, as it always did (the window's own width is what says a phone).
  const iconsOnly = !phone && width > 0 && width < HEADER_ICONS_BELOW
  return (
    <div className={styles.headerChrome} data-header-icons={iconsOnly ? '' : undefined} ref={ref}>
      {narrow ? null : <div className={styles.headerLeft}><HeaderContext /></div>}
      {/* Agentiko is a distinct surface, not a page utility — pull its toggle out of the
          search/notifications/theme cluster and set it beside the user menu, behind a divider.
          R1: below `sm`, or when the header itself is that narrow, it cannot hold all five, so the theme
          toggle and the bell move into the account menu and search, Agentiko and the account menu stay.
          Between the two widths, search and Agentiko are icons (CSS keyed on `data-header-icons`). */}
      <HeaderIconsProvider value={iconsOnly}>
        <div className={`${styles.headerRight} ${compact ? styles.headerRightCompact : ''}`}>
          <CommandPalette />
          {compact ? null : <><NotificationsBell /><ThemeToggle /><span className={styles.headerDivider} /></>}
          <AgentikoToggle />
          <UserMenu withPageUtilities={compact} />
        </div>
      </HeaderIconsProvider>
    </div>
  )
}

/** Bottom-of-Sider block: the user (avatar + name from the token) as one button that opens the account menu,
 * which also carries the build marker (version and git short-SHA, inlined at build time by vite.config.ts
 * `define`; nothing hardcoded). A block that looked like a control and did nothing is gone. */
export const SiderFooter = () => (
  <div className={styles.siderFooter}>
    <UserMenu variant='sider' />
  </div>
)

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
  const { t } = useTranslation()
  const { deniedRoutes, landing, menuRoutes, routes } = useRoutesContext()
  // `/` opens the navigation's first page, so the brand mark names that page by its sidebar label.
  const home = homeRoute(menuRoutes, deniedRoutes, landing)?.title?.trim()
  const { pathname } = useLocation()
  // The browser-tab title of every page the shell serves (hooks/useDocumentTitle).
  useDocumentTitle(documentTitleOf(pathname, menuRoutes))
  // A page opened from a row or a card takes the focus the row had (WCAG 2.4.3).
  useRouteFocus(pathname)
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
      <PageScopeProvider>
        {/* THE LANGUAGE, before the first paint (i18n/LocaleBoot): the person's read starts now, alongside the
          shell's first widget fetch (everything below is mounted at once), and what is below is not shown
          until `setLocale` has run, so no flash of another language. Below the provider: the read is made
          with the session's bearer. */}
        <LocaleBoot>
          {/* The SSE firehose into the live-refresh registry (dormant: LIVE_REFRESH_FIREHOSE_ENABLED).
          Here, below the provider, because it streams with the session's bearer. */}
          <LiveRefreshFirehose />
          <ShellSlotsProvider value={{
            // The routed page owns the route's inputs again (see the 'chrome' scope on the shell below).
            content: <><SignedInNote /><VerifiedNote /><Breadcrumb className={styles.contentCrumb} /><FrameStaleLine /><WidgetScopeProvider scope='page'><Outlet /></WidgetScopeProvider></>,
            header: <HeaderChrome />,
            routeKey: pathname,
            // The brand mark in the sidebar links home, in-app (no reload), named like the 404 page's button.
            siderBrand: (brand) => (
              <Link aria-label={home ? t('app.auth.not-found.go-to', { page: home }) : t('app.auth.not-found.go-to-first')} className={styles.brandLink} to={carryScopeParams('/')}>{brand}</Link>
            ),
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
                    <FrameStaleScope><WidgetRenderer frame key='shell' widgetEndpoint={config!.api.INIT} /></FrameStaleScope>
                  </WidgetScopeProvider>
                </AgentikoShell>
                <Drawer />
                <Modal />
                <SessionResumeModal />
                <LeaveGuard />
                <StepUpNoticeHost />
                {/* Rendered here (not in the header chrome) so the server-driven Layout widget's
                remounts never tear it down — the header only carries the bell. */}
                <NotificationsDrawer />
              </AgentikoProvider>
            </NotificationsProvider>
          </ShellSlotsProvider>
        </LocaleBoot>
      </PageScopeProvider>
    </SignedInTransportProvider>
  )
}

export default ShellRoute
