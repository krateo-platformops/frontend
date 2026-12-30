import { Breadcrumb as AntdBreadcrumb, type BreadcrumbProps } from 'antd'

import { AppPathLink, isAppPath } from '../../components/AppLink/AppLink'
import type { WidgetProps } from '../../types/Widget'

import type { Breadcrumb as WidgetType } from './Breadcrumb.type'

export type BreadcrumbWidgetData = WidgetType['spec']['widgetData']

type ItemRender = NonNullable<BreadcrumbProps['itemRender']>

/**
 * A crumb that links to a page of this app goes through the router, as every other link to a page does (AppPathLink): the
 * page changes without loading the portal again, and a page the person cannot open is its words only. antd drew a plain
 * `<a href>` for it, which reloaded the whole application (frontend#1543). The last crumb is the page you are on, never a
 * link; any other address stays antd's own link.
 */
const itemRender: ItemRender = (item, _params, items) => {
  const last = items.indexOf(item) === items.length - 1
  if (!last && isAppPath(item.href)) { return <AppPathLink href={item.href}>{item.title}</AppPathLink> }
  if (!last && item.href) { return <a href={item.href}>{item.title}</a> }
  return <span>{item.title}</span>
}

/**
 * Faithful wrapper of antd `Breadcrumb`: an ordered list of crumbs (`items`,
 * each an optional link) and an optional `separator`. The items are supplied by
 * the CR; a client caller (e.g. a routed shell) can compute them from the router
 * and render this same widget.
 */
const Breadcrumb = ({ widgetData }: WidgetProps<BreadcrumbWidgetData>) => {
  const { items, separator } = widgetData

  return <AntdBreadcrumb itemRender={itemRender} items={items} separator={separator} />
}

export default Breadcrumb
