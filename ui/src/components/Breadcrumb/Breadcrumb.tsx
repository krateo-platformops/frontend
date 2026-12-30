import { Breadcrumb as AntdBreadcrumb, Typography } from 'antd'
import type { BreadcrumbItemType } from 'antd/es/breadcrumb/Breadcrumb'
import { type ReactNode, useMemo, useSyncExternalStore } from 'react'
import { Link, useMatches } from 'react-router'

import { builderRegistry, subscribeBuilders } from '../../builders/builderRegistry'
import { useRoutesContext } from '../../context/RoutesContext'
import { useTranslation } from '../../i18n'
import type { AppMessageKey } from '../../i18n/chrome'

import styles from './Breadcrumb.module.css'

/** A leaf name longer than this is drawn in two parts, so a cut falls in its middle (below). */
const SPLIT_FROM = 24
/** About how much of a long name's END always stays visible. */
const TAIL_LENGTH = 14

/**
 * Where a long name is split: at the first separator within its last TAIL_LENGTH characters, so the
 * visible end is a whole part of the name ("-20261123-1"), or that many characters when there is
 * none. Undefined when the name is short enough to be drawn whole.
 */
export const splitLeaf = (name: string): [head: string, tail: string] | undefined => {
  if (name.length <= SPLIT_FROM) { return undefined }
  const from = name.length - TAIL_LENGTH
  const separator = [...name.slice(from)].findIndex((character) => '-._/:'.includes(character))
  const at = separator >= 0 ? from + separator : from
  return [name.slice(0, at), name.slice(at)]
}

/** A part of a route that is any name (a namespace, a resource): it stands for itself in a shape. */
const NAME = '*'

/**
 * The words a page address is made of, apart from its section and the names in it. Each is matched on its WHOLE route shape and place, never on
 * the word: a composition, a namespace or a blueprint named "install", "new" or "runs" is a name (case-sensitive) and stays as it is.
 * Every address the portal's pages declare is listed in the test beside this file, which fails when one of its words is drawn raw.
 */
const CRUMB_WORDS: Array<[shape: string[], at: number, word: AppMessageKey]> = [
  [['marketplace', NAME, 'install'], 2, 'app.shell.breadcrumb.install'],
  [['blueprints', NAME, NAME, 'new'], 3, 'app.shell.breadcrumb.new'],
  [['blueprints', 'onboard'], 1, 'app.shell.breadcrumb.onboard'],
  [['agents', 'new'], 1, 'app.shell.breadcrumb.new'],
  [['agents', 'policies'], 1, 'app.shell.breadcrumb.policies'],
  [['agents', 'policies', 'new'], 1, 'app.shell.breadcrumb.policies'],
  [['agents', 'policies', 'new'], 2, 'app.shell.breadcrumb.new'],
  [['alerts', 'new'], 1, 'app.shell.breadcrumb.new'],
  [['clusters', 'register'], 1, 'app.shell.breadcrumb.register'],
  [['controller-builder', 'configure', NAME, NAME], 1, 'app.shell.breadcrumb.configure'],
  [['controller-pools', NAME, NAME], 0, 'app.shell.breadcrumb.controller-pools'],
  [['observability', 'components', NAME], 1, 'app.shell.breadcrumb.components'],
  [['observability', 'traces', NAME], 1, 'app.shell.breadcrumb.traces'],
  [['resources', NAME, NAME, NAME, NAME, NAME], 0, 'app.shell.breadcrumb.resources'],
  [['reviews', 'proposals', NAME], 1, 'app.shell.breadcrumb.proposals'],
  [['reviews', 'runs', NAME], 1, 'app.shell.breadcrumb.runs'],
  [['service-desk', 'new'], 1, 'app.shell.breadcrumb.new'],
  [['settings', 'access', NAME, 'change'], 3, 'app.shell.breadcrumb.change'],
  [['settings', 'marketplace', 'registries', 'new'], 3, 'app.shell.breadcrumb.new'],
  [['settings', 'users', 'new'], 2, 'app.shell.breadcrumb.new'],
  [['settings', 'users', NAME, 'group'], 3, 'app.shell.breadcrumb.group'],
  [['settings', 'users', NAME, 'password'], 3, 'app.shell.breadcrumb.password'],
  [['settings', 'users', 'created', NAME], 2, 'app.shell.breadcrumb.created'],
]

/** The Settings sections that are tabs of the Settings page, not nav entries of their own: the word each is called, by its whole path. */
const SETTINGS_SECTIONS: Record<string, 'app.shell.breadcrumb.access' | 'app.shell.breadcrumb.marketplace' | 'app.shell.breadcrumb.users' | 'app.shell.breadcrumb.registries'> = {
  'settings/access': 'app.shell.breadcrumb.access',
  'settings/marketplace': 'app.shell.breadcrumb.marketplace',
  'settings/marketplace/registries': 'app.shell.breadcrumb.registries',
  'settings/users': 'app.shell.breadcrumb.users',
}

/**
 * The words of a crumb the nav does not label: a fixed word of the page's address (an action, a kind of thing) or the Settings section the part
 * stands for. Undefined for anything else, which stays as it is.
 */
export const actionWord = (parts: string[], index: number, t: (key: AppMessageKey) => string): string | undefined => {
  const section = SETTINGS_SECTIONS[parts.slice(0, index + 1).join('/')]
  if (section) { return t(section) }
  const word = CRUMB_WORDS.find(([shape, at]) => at === index && shape.length === parts.length && shape.every((part, place) => part === NAME || part === parts[place]))

  return word ? t(word[2]) : undefined
}

/**
 * The shell's breadcrumb, at the top of the page's content (UX audit BC-1, 2026-11-25):
 *
 *   - Only on a page BELOW a first-level one. On a first-level page (/compositions) it was one crumb
 *     repeating the page's own title, so nothing is drawn, the wrapper included.
 *   - Only the SECTION crumb is the upper-case eyebrow; any crumb that is a registered page route with a nav label
 *     shows that label. Route words and object names keep their own
 *     case: names are case-sensitive and people copy them, and upper-casing them showed a name the
 *     object does not have ("KRATEO-SYSTEM / EVENT-FEEDBACK-FORM", a trace id in capitals).
 *   - A long last crumb is cut in the MIDDLE: its end, the part that tells two names apart
 *     ("sre-certificate-expiry-warning-20261123-1"), always stays visible, and the full name is the
 *     crumb's title. The text in the page is the whole name either way, so it copies whole.
 */
const Breadcrumb = ({ className }: { className?: string }) => {
  const { t } = useTranslation()
  const matches = useMatches()
  const { menuRoutes } = useRoutesContext()
  const path = matches.filter(({ pathname }) => pathname !== '/')[0]?.pathname?.replace('/', '')
  // A Builder's `/<builder>/compose` is a place, not an object name: its last crumb reads "Compose", in the
  // language of the page, instead of the raw lower-case route word. (The shell serves its routes from a nested
  // router, so the Builder is found by its route in the registry, not by a match id.)
  const isBuilderRoute = useSyncExternalStore(subscribeBuilders, () => path !== undefined && builderRegistry.get({ route: `/${path}` }) !== undefined)

  const items = useMemo((): Partial<BreadcrumbItemType>[] => {
    const splitPath = (path ?? '').split('/').filter(Boolean)
    if (splitPath.length < 2) { return [] }

    return splitPath.map((pathElement, index) => {
      const isLast = index === splitPath.length - 1
      // Truncation bias (#69 §0.1): only the LEAF crumb (a long K8s resource name) is allowed to
      // shorten; the section + namespace crumbs — the CLICKABLE ones — stay fully readable. The
      // per-position flex-shrink in the CSS makes the last crumb the single shrink target.
      const className = [styles.breadcrumbItem, index === 0 ? styles.section : '', isLast ? styles.leaf : ''].filter(Boolean).join(' ')
      // A crumb shows the NAV LABEL of the page route it stands for, not the raw slug: /kog-builder reads
      // "API Builder" and /settings/capabilities reads "Capabilities & roles", matching the sidebar item and
      // the page H1, in the language the nav was resolved in. The label comes from the same chart nav CR that
      // feeds the sidebar, so they cannot drift. A segment that is not a registered route with a label (a
      // namespace, a resource name) stays verbatim on purpose: those are Kubernetes names, case-sensitive.
      const routePath = `/${splitPath.slice(0, index + 1).join('/')}`
      const sectionLabel = menuRoutes.find((route) => route.path === routePath)?.title || undefined
      const crumbText = sectionLabel ?? (isLast && isBuilderRoute && pathElement === 'compose' ? t('app.shell.breadcrumb.compose') : actionWord(splitPath, index, t) ?? pathElement)
      // The first crumb (the section) links to its list route, ONLY if that list route exists: the
      // nav declares only the six-segment detail route for `/resources`, so an unconditional link
      // 404'd. `menuRoutes` is the nav's own route list. On a composition detail route
      // (/compositions/:namespace/:name) the namespace crumb links to the per-namespace list. Other
      // intermediate segments have no list route, so they stay plain text.
      let to: string | undefined
      if (index === 0 && !isLast) {
        to = menuRoutes.some((route) => route.path === `/${splitPath[0]}`) ? `/${splitPath[0]}` : undefined
      } else if (index === 1 && !isLast && splitPath[0] === 'compositions') {
        to = `/${splitPath[0]}/${splitPath[1]}`
      }

      const parts = isLast ? splitLeaf(crumbText) : undefined
      let text: ReactNode = crumbText
      if (to) {
        text = <Link className={styles.link} to={to}>{crumbText}</Link>
      } else if (parts) {
        text = <><span className={styles.leafHead}>{parts[0]}</span><span className={styles.leafTail}>{parts[1]}</span></>
      }

      // No antd `ellipsis` (its JS measurement over-truncates even with room): the CSS shortens
      // only past the cap, and `title` is the tooltip with the whole name.
      return { title: <Typography.Text className={className} title={crumbText}>{text}</Typography.Text> }
    })
  }, [path, menuRoutes, isBuilderRoute, t])

  if (items.length === 0) { return null }
  return <div className={className}><AntdBreadcrumb items={items}/></div>
}

export default Breadcrumb
