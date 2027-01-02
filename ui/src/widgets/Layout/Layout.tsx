import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Layout as AntdLayout, Drawer, Grid } from 'antd'
import { useContext, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import HeaderIconButton from '../../components/HeaderIconButton'
import FailedPart from '../../components/RefChild/FailedPart'
import { HeaderContextEndpointProvider, ShellSlotsProvider, useShellSlots } from '../../components/Shell/ShellSlots'
import type { ShellSlots } from '../../components/Shell/ShellSlots'
import WidgetRenderer from '../../components/WidgetRenderer'
import { ChromeSlotProvider } from '../../context/ChromeSlotContext'
import { ConfigContext } from '../../context/ConfigContext'
import { SilentStaleScope } from '../../context/StaleNoteContext'
import { t as translate, useTranslation } from '../../i18n'
import type { RefFailure, ResourcesRefs, WidgetProps } from '../../types/Widget'
import { getEndpointUrl } from '../../utils/utils'

import styles from './Layout.module.css'
import type { Layout as WidgetType } from './Layout.type'
import { savedBrandMark } from './savedBrandMark'

export type LayoutWidgetData = WidgetType['spec']['widgetData']

const { Content, Footer, Header, Sider } = AntdLayout

/**
 * WCAG 1.4.10 (Reflow), audit item R1: the shell's responsive DEFAULT, so a Layout CR that sets
 * none of the Sider's responsive props still fits a tablet and a phone.
 *
 * - From `lg` (992 px) up, nothing changes: the Sider at its full width.
 * - Below `lg` the Sider collapses to antd's icon rail. That is antd's own `breakpoint` behaviour,
 *   so a CR's `breakpoint`, `collapsedWidth`, `collapsible` and `defaultCollapsed` still win.
 * - Below `md` (768 px) there is no room for even the rail, so the Sider leaves the layout and its
 *   content opens in an antd Drawer from a button in the header. That needs a header to put the
 *   button in; a Layout without one keeps the rail.
 */
const DEFAULT_SIDER_BREAKPOINT = 'lg'

/** The width the Sider has when nothing sets one: antd's own default. */
const ANTD_SIDER_WIDTH = 200

/** The collapsed state a person left the Sider in, or undefined when they never chose. Storage can be
 * missing or throw (a private window): then nothing is remembered, and the CR's default applies. */
const readCollapsed = (key: string): boolean | undefined => {
  try {
    const value = localStorage.getItem(key)
    return value === null ? undefined : value === 'true'
  } catch {
    return undefined
  }
}

const writeCollapsed = (key: string, collapsed: boolean): void => {
  try {
    localStorage.setItem(key, String(collapsed))
  } catch { /* storage denied: not remembered */ }
}

// Stable empty slots — a Layout resets the shell-slot context for its descendants
// (see render), so a nested Layout inherits none of the app-shell chrome.
const EMPTY_SHELL_SLOTS: ShellSlots = {}

/**
 * `chrome`: the region is a small strip (a header, a footer, the sider's brand header). A widget that
 * fails in it, or anywhere below it, shows one line inside the strip rather than the full failure card,
 * which does not fit and was painted over the sidebar and the page (ChromeSlotContext). The content
 * region and the navigation are not chrome in this sense: the page body keeps the full card, and the
 * navigation has its own notice.
 */
const slot = (resourceRefId: string | undefined, resourcesRefs: ResourcesRefs, failedRefs?: Record<string, RefFailure>, failureNotice?: 'navigation', chrome = false) => {
  if (!resourceRefId) { return null }
  const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
  if (endpoint) {
    const renderer = <WidgetRenderer failureNotice={failureNotice} widgetEndpoint={endpoint} />
    return chrome ? <ChromeSlotProvider>{renderer}</ChromeSlotProvider> : renderer
  }
  // snowplow reported the region's widget as failed (>= 1.12.75): say so where it would be, instead
  // of an empty region. The sider reads as the navigation (approved mockup, section 2).
  const failure = failedRefs?.[resourceRefId]
  return failure ? <FailedPart failure={failure} title={failureNotice === 'navigation' ? translate('app.shell.navigation-notice.dependency') : undefined} /> : null
}

/**
 * Faithful wrapper of antd `Layout`: Header / Sider / Content / Footer regions,
 * each rendering a child widget resolved from `resourcesRefs`. When a Sider is
 * present it sits full-height on the left with Header/Content/Footer stacked
 * beside it (antd's canonical sidebar layout).
 */
const Layout = ({ failedRefs, resourcesRefs, uid, widgetData }: WidgetProps<LayoutWidgetData>) => {
  const { t } = useTranslation()
  const { content, effects, footer, hasSider, header, headerContext, sider } = widgetData
  // The app shell (loaded via INIT) is the one Layout that reads real slots: regions
  // the CR leaves unset fall back to engine chrome (header → interactive controls,
  // content → the routed <Outlet/>, sider footer → the user block). Every Layout then
  // resets these to empty for its subtree (see the wrapped return), so a NESTED Layout
  // reads none of them and renders purely from its own resourceRefIds.
  const shell = useShellSlots()
  const config = useContext(ConfigContext)?.config
  // The brand mark links home where the shell supplies a link; any other Layout draws it as it is.
  const brand = (node: ReactNode) => (shell.siderBrand && node ? shell.siderBrand(node) : node)
  const headerContent = header ? slot(header, resourcesRefs, failedRefs, undefined, true) : shell.header
  const contentBody = content ? slot(content, resourcesRefs, failedRefs) : shell.content

  // The widget of the header's context slot, by endpoint: the shell's header chrome renders it
  // (components/Shell HeaderContext) wherever the chrome puts that slot.
  const headerContextEndpoint = headerContext ? getEndpointUrl(headerContext, resourcesRefs) : undefined

  // Side-effect widgets (e.g. Theme): always-mounted, produce no UI. Rendered inside a
  // display:none host so an effect widget that accidentally emits markup can't disturb the
  // layout, while its React effects (which is where the global state is applied) still run.
  const effectNodes = (effects ?? []).map((refId) => {
    const endpoint = getEndpointUrl(refId, resourcesRefs)
    return endpoint ? <WidgetRenderer key={refId} optional widgetEndpoint={endpoint} /> : null
  })

  // R1 (see DEFAULT_SIDER_BREAKPOINT). `md === false` rather than `!md`: until antd's first
  // media-query answer `screens` is empty, and an unknown width keeps the Sider in the layout.
  const screens = Grid.useBreakpoint()
  const offCanvas = Boolean(sider) && Boolean(headerContent) && screens.md === false
  const [navOpen, setNavOpen] = useState(false)
  // Picking a page from the drawer closes it: a navigation changes the shell's routeKey. React's
  // "adjust state when a prop changes" pattern, so the drawer is never painted open on the new page.
  const [routeKey, setRouteKey] = useState(shell.routeKey)
  if (routeKey !== shell.routeKey) {
    setRouteKey(shell.routeKey)
    setNavOpen(false)
  }

  // The Sider's collapsed state, held here so the Sider's header can follow it. antd's `onCollapse`
  // reports the `breakpoint` as well as the trigger, and the state starts from the CR's
  // `defaultCollapsed`, as antd's own would. The Sider is controlled by it rather than mirrored:
  // a Sider remounted on leaving the phone drawer starts again from its initial state, and antd
  // reports a breakpoint answer only when it differs from that, so a mirror could keep a stale value.
  //
  // WHAT A PERSON CHOSE IS KEPT. Pressing the Sider's trigger is a choice, remembered in this browser
  // (per Layout, by its uid) so the next visit opens the way they left it; it wins over the CR's
  // `defaultCollapsed`. antd's own breakpoint answers are not choices and are never stored.
  const storageKey = `krateo.sider.collapsed.${uid}`
  const [siderCollapsed, setSiderCollapsed] = useState(() => readCollapsed(storageKey) ?? sider?.defaultCollapsed ?? false)

  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuButton = offCanvas ? (
    <HeaderIconButton ariaExpanded={navOpen} ariaLabel={t('app.widgets.layout.menu')} icon={['fas', 'bars'] as IconProp} onClick={() => setNavOpen(true)} ref={menuButtonRef} />
  ) : null

  const regions = (
    <>
      {headerContent ? <Header className={styles.header}>{menuButton}{headerContent}</Header> : null}
      <Content className={styles.content}>{contentBody}</Content>
      {footer ? <Footer>{slot(footer, resourcesRefs, failedRefs, undefined, true)}</Footer> : null}
    </>
  )

  // The CR's own Sider header sits at the top of the column: `collapsedHeader` while the Sider is
  // the icon rail, `header` otherwise, and `header` in both states when that is all the CR sets.
  // The drawer's Sider is never collapsed. The key remounts the slot when the reference changes,
  // so one widget's error state is never shown for the other.
  const siderColumn = (collapsed: boolean) => {
    if (!sider) { return null }
    const headerRef = collapsed ? (sider.collapsedHeader ?? sider.header) : sider.header
    return (
      <div className={styles.sider}>
        {headerRef ? <div className={collapsed ? `${styles.siderHeader} ${styles.siderHeaderCollapsed}` : styles.siderHeader} key={headerRef}>{brand(savedBrandMark(config, collapsed) ?? slot(headerRef, resourcesRefs, failedRefs, undefined, true))}</div> : null}
        {shell.siderHeader}
        {/* The navigation: a failed read is one line here, and the page area says why (WidgetPage). */}
        <div className={styles.siderBody}>{slot(sider.resourceRefId, resourcesRefs, failedRefs, 'navigation')}</div>
        {shell.siderFooter}
      </div>
    )
  }

  // The Sider's slot stays in place while it is empty, so crossing `md` (a phone turned sideways)
  // never remounts the regions beside it, and with them the routed page and whatever it holds.
  const layout = !sider ? (
    <AntdLayout className={styles.shell}>{regions}</AntdLayout>
  ) : (
    <AntdLayout className={styles.shell} hasSider={hasSider ?? true}>
      {offCanvas ? null : (
        <Sider
          aria-label={t('app.widgets.layout.navigation')}
          breakpoint={sider.breakpoint ?? DEFAULT_SIDER_BREAKPOINT}
          className={styles.siderRegion}
          collapsed={siderCollapsed}
          collapsedWidth={sider.collapsedWidth}
          collapsible={sider.collapsible}
          onCollapse={(collapsed, type) => {
            if (type === 'clickTrigger') {
              writeCollapsed(storageKey, collapsed)
              setSiderCollapsed(collapsed)
              return
            }
            // A width answer: below the breakpoint the rail is always collapsed, as antd reports it. At and
            // above it, antd reports "expanded" on every mount, which must not undo what the person chose.
            setSiderCollapsed(collapsed || (readCollapsed(storageKey) ?? false))
          }}
          reverseArrow={sider.reverseArrow}
          theme={sider.theme}
          width={sider.width}
        >
          {siderColumn(siderCollapsed)}
        </Sider>
      )}
      <AntdLayout>{regions}</AntdLayout>
    </AntdLayout>
  )

  // Below `md`: the same Sider content in a Drawer over the page. antd closes it on Escape and on a
  // tap on the mask. `forceRender` keeps it mounted while closed (hidden, so out of the
  // accessibility tree): the nav Menu inside is the app's route source, and the routes it registers
  // must exist before anyone opens the drawer.
  //
  // Focus goes back to the menu button by name, once the drawer has finished closing. antd's own
  // return goes to "whatever had focus when it opened", which a pre-rendered drawer can capture as
  // itself (seen in jsdom); the button is the one right answer however the drawer was closed.
  const navDrawer = offCanvas && sider ? (
    <Drawer
      afterOpenChange={(isOpen) => { if (!isOpen) { menuButtonRef.current?.focus() } }}
      aria-label={t('app.widgets.layout.navigation')}
      closable={false}
      forceRender
      onClose={() => setNavOpen(false)}
      open={navOpen}
      placement='left'
      size={sider.width ?? ANTD_SIDER_WIDTH}
      styles={{ body: { padding: 0 } }}
    >
      {/* The drawer round it is the named dialog; a second landmark in it would only repeat that. */}
      <Sider className={`${styles.siderRegion} ${styles.drawerSider}`} role='presentation' theme={sider.theme} width='100%'>
        {siderColumn(false)}
      </Sider>
    </Drawer>
  ) : null

  // Scope the app-shell slots to THIS Layout: descendants get empty slots, so a nested
  // Layout (rendered inside `content`) inherits no header / content / sider-footer chrome.
  return (
    <ShellSlotsProvider value={EMPTY_SHELL_SLOTS}>
      <HeaderContextEndpointProvider value={headerContextEndpoint}>
        {effectNodes.length > 0 ? <div style={{ display: 'none' }}><SilentStaleScope>{effectNodes}</SilentStaleScope></div> : null}
        {layout}
        {navDrawer}
      </HeaderContextEndpointProvider>
    </ShellSlotsProvider>
  )
}

export default Layout
