import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Badge, Menu as AntdMenu, type MenuRef } from 'antd'
import type { ItemType } from 'antd/es/menu/interface'
import { type FocusEvent, type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useConfigContext } from '../../context/ConfigContext'
import { offerableRoutes } from '../../context/routePath'
import { createRoute, useRoutesContext } from '../../context/RoutesContext'
import { useInPageContent } from '../../context/WidgetScopeContext'
import { useTranslation } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { spacing } from '../../theme/tokens'
import type { WidgetProps } from '../../types/Widget'
import { carryScopeParams, navigateOrExternal } from '../../utils/navigation'
import { mayWritePersonalData } from '../../utils/signInSession'

import styles from './Menu.module.css'
import type { Menu as WidgetType } from './Menu.type'
import { navItemProps, navRootProps } from './navAnchor'
import { FailedNavIcon, FailedNavLabel, NavUncheckedNotice } from './NavFailure'
import { buildNavModel, type InlineNavItem, type NavEntry } from './navModel'
import { reportPathClaims } from './reportPathClaims'
import { titleWhenCut } from './titleWhenCut'

export type MenuWidgetData = WidgetType['spec']['widgetData']

/**
 * The antd items for the nav entries, in their order. A run of consecutive entries that name the
 * same `group` becomes one antd item group, whose title is the heading (Menu.module.css draws it as
 * a section label, and as a short rule in the collapsed icon rail). An entry with no group, and a
 * divider, stay at the top level and end the run, so a nav whose items carry no groups renders
 * exactly as it did before groups existed.
 */
const BADGE_CEILING = 99

const toMenuItems = (
  entries: NavEntry[],
  explained: string | undefined,
  explain: (key: string | undefined, target?: Element) => void,
  badgeName: (count: number) => string,
): ItemType[] => {
  const items: ItemType[] = []
  let run: { children: ItemType[]; name: string } | undefined
  for (const entry of entries) {
    if (entry.type === 'divider') {
      run = undefined
      items.push({ key: entry.key, type: 'divider' })
      continue
    }
    const { badge, failure } = entry
    const label = badge ? (
      <span className={styles.navLabel}>
        <span>{entry.label}</span>
        {/* The count is part of the row's name for a screen reader; the drawn badge is decoration. */}
        <span className={styles.srOnly}>{badgeName(badge)}</span>
        <Badge aria-hidden className={styles.navBadge} count={badge} overflowCount={BADGE_CEILING} />
      </span>
    ) : entry.label
    const glyph = entry.iconName ? <FontAwesomeIcon icon={entry.iconName as IconProp} /> : undefined
    // In the folded icon rail the label (and its count) has no room: the count rides on the icon's corner instead, as the same
    // antd Badge (99+ above 99), drawn only there (Menu.module.css). The row's accessible name and its tooltip carry the number.
    const icon = glyph && badge
      ? <span className={styles.iconWithCount}>{glyph}<Badge aria-hidden className={styles.iconBadge} count={badge} overflowCount={BADGE_CEILING} size='small' /></span>
      : glyph
    const item: ItemType = {
      // Our own anchor for the label, so the Agentiko tour can spotlight this row without
      // reading antd's class names (navAnchor.ts).
      ...navItemProps(entry.label),
      icon,
      key: entry.key,
      label,
      // The folded rail's tooltip names the entry; with a count it says the count too.
      ...(badge && entry.label ? { title: `${entry.label}, ${badgeName(badge)}` } : {}),
      // A label the rail cuts is given in full as the row's title when the row is met; one that fits carries none.
      ...(badge ? {} : {
        onFocus: (event: FocusEvent) => { titleWhenCut(event.currentTarget, entry.label) },
        onMouseEnter: ({ domEvent }: { domEvent: MouseEvent }) => { titleWhenCut(domEvent.currentTarget, entry.label) },
      }),
      // An entry snowplow could not check: marked, and explained on hover or focus of its row.
      ...(failure && {
        icon: <FailedNavIcon failure={failure} iconName={entry.iconName} />,
        label: <FailedNavLabel failure={failure} label={entry.label ?? ''} open={explained === entry.key} />,
        onBlur: () => { explain(undefined) },
        onFocus: (event: FocusEvent) => { explain(entry.key, event.currentTarget) },
        onMouseEnter: ({ domEvent }: { domEvent: MouseEvent }) => { explain(entry.key, domEvent.currentTarget) },
        onMouseLeave: () => { explain(undefined) },
      }),
    }
    if (!entry.group) {
      run = undefined
      items.push(item)
    } else if (run?.name === entry.group) {
      run.children.push(item)
    } else {
      run = { children: [item], name: entry.group }
      items.push({ children: run.children, key: `group-${entry.key}`, label: entry.group, type: 'group' })
    }
  }
  return items
}

export function Menu({ deniedRefIds, failedRefs, resourcesRefs, uid, widgetData }: WidgetProps<MenuWidgetData>) {
  const { items: navItems = [], mode, theme } = widgetData
  const location = useLocation()
  const navigate = useNavigate()
  const { menuRoutes, registerRoutes, updateMenuRoutes } = useRoutesContext()
  const { config } = useConfigContext()
  const namespace = config?.params.FRONTEND_NAMESPACE
  // A Menu inside a page's content is that page's own menu, not the navigation: it neither writes the routes nor redirects `/`.
  // Two Menus writing one shared route list replaced each other's routes on every render, a loop that took the sidebar down
  // (frontend#1531). It is drawn on the page's ground, not with the sidebar's colours made for the dark rail (frontend#1548).
  const inPage = useInPageContent()

  // Nav data is inline on widgetData.items (the folded form) — the single route source.
  // `deniedRefIds` rides along so the gate can tell "this ref was denied" from "no ref was
  // evaluated at all"; without it an upstream failure deletes the whole sidebar (frontend#295).
  // `failedRefs` are the refs snowplow could not check: shown and marked, never hidden (#533).
  const { claims, denied, entries, landing, routes, unchecked } = useMemo(
    () => buildNavModel(navItems as InlineNavItem[], resourcesRefs, namespace, deniedRefIds, failedRefs),
    [navItems, resourcesRefs, namespace, deniedRefIds, failedRefs]
  )
  // A path claimed by more than one page (the same page generated into each tenant's namespace) opens exactly one of them. One
  // message in the console names the path, the page that opens and the others, once per distinct claim and not on every render.
  useEffect(() => {
    if (!inPage) { reportPathClaims(claims) }
  }, [claims, inPage])
  // The failed entry whose explanation is open. Not in the collapsed icon rail: antd's own tooltip
  // shows the label there, and the label carries the explanation.
  const [explained, setExplained] = useState<string>()
  const explain = useCallback((key: string | undefined, target?: Element) => {
    setExplained(target?.closest('.ant-menu-inline-collapsed') ? undefined : key)
  }, [])

  useEffect(() => {
    if (!inPage && routes.length > 0) {
      if (mayWritePersonalData()) { localStorage.setItem('routes', JSON.stringify(routes)) }
      updateMenuRoutes(routes, denied, landing)
      // Register param-capable React-Router routes from the nav — the INIT route
      // source that replaces the routes-loader. registerRoutes dedups by path.
      registerRoutes(routes.flatMap((route) => (route.endpoint ? [createRoute({ endpoint: route.endpoint, path: route.path })] : [])))
    }
  }, [routes, denied, inPage, landing, updateMenuRoutes, registerRoutes])

  useEffect(() => {
    if (!inPage && location.pathname === '/' && menuRoutes.length > 0) {
      // `/?projects=…` is a legitimate landing URL (a shared, project-scoped link), so the
      // redirect to the landing page must keep the scope rather than drop it on arrival.
      // With no declared landing, the first page this person is not known to be refused.
      void navigate(carryScopeParams(landing ?? (offerableRoutes(menuRoutes, denied)[0] ?? menuRoutes[0]).path))
    }
  }, [denied, inPage, landing, location.pathname, menuRoutes, navigate])

  const { t } = useTranslation()
  const menuItems: ItemType[] = useMemo(
    () => toMenuItems(entries, explained, explain, (count) => t('app.shell.nav.badge', { count })),
    [entries, explained, explain, t],
  )

  // Highlight the nav item whose path is the longest prefix of the current route, so
  // child routes (e.g. /compositions/:namespace, /compositions/:namespace/:name, the
  // marketplace create flow) keep their section selected. An exact match is naturally
  // the longest prefix; the trailing-slash guard stops /blueprints matching a sibling
  // like /blueprintsfoo. Read from the flat entries, not the antd items: an entry under a group
  // heading is a child of the group item there. Dividers have no path to match.
  const navKeys = useMemo(() => entries.flatMap((entry) => (entry.type === 'divider' ? [] : [entry.key])), [entries])
  const selectedKey = useMemo(() => {
    const path = location.pathname
    return navKeys
      .filter((key) => path === key || path.startsWith(`${key}/`))
      .sort((left, right) => right.length - left.length)[0]
  }, [navKeys, location.pathname])

  const [firstNavKey] = navKeys

  // The page you are on is marked in the sidebar only if its row is in view. On a laptop (801px tall)
  // the nav is longer than the rail, and a page low in it (Clusters, Service desk) opened from a
  // link or the address bar was selected below the fold, with nothing to say so (UX audit SB-1).
  // When the selection changes its row is scrolled into the rail's view; `nearest` leaves a row
  // already visible where it is, so a click in the sidebar moves nothing.
  const menuRef = useRef<MenuRef>(null)
  useEffect(() => {
    if (!selectedKey) { return }
    menuRef.current?.menu?.list.querySelector('.ant-menu-item-selected')?.scrollIntoView({ block: 'nearest' })
  }, [selectedKey])

  const nav = (
    <AntdMenu
      {...navRootProps}
      className={inPage ? styles.pageMenu : styles.menu}
      defaultSelectedKeys={firstNavKey ? [firstNavKey] : []}
      // antd writes this as the row's inline padding-left (indent × level, and every entry is level
      // one, grouped or not, since an item group adds no level). 8px inside the Sider's 16px padding
      // puts each icon on the rail's one left edge, x = 24, with the logo and the group headings.
      // In the collapsed icon rail antd centres the icon instead and writes no indent.
      inlineIndent={spacing.sm}
      items={menuItems}
      key={uid}
      mode={mode ?? 'inline'}
      // Through the shared entry point, NOT a bare `navigate(item.key)`: a nav key is a bare
      // pathname, so clicking the sidebar used to drop the whole query — wiping the header's
      // project scope on the first navigation (the reported bug). navigateOrExternal carries
      // the global scope params across.
      onClick={(item) => { navigateOrExternal(navigate, item.key) }}
      ref={menuRef}
      selectedKeys={selectedKey ? [selectedKey] : []}
      theme={theme}
      // R1: in the collapsed icon rail (a Sider below `lg`) antd names each icon in a tooltip, on
      // hover only by default. A keyboard user arrowing through the icons needs the same name, so
      // it opens on focus too. Outside a collapsed Sider antd shows no tooltip at all.
      tooltip={{ trigger: ['hover', 'focus'] }}
    />
  )
  if (!unchecked) { return nav }
  return (
    <>
      <NavUncheckedNotice failures={unchecked} />
      {nav}
    </>
  )
}
