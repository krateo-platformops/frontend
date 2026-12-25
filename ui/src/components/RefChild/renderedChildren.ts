/**
 * WHICH CHILDREN A CONTAINER DRAWS THE MOMENT ITS ANSWER ARRIVES, by kind (prefetch children on
 * answer, approved 2026-11-22; hooks/prefetchChildren.ts reads this).
 *
 * Only the containers that render children through RefChild or a slot are listed, and each
 * lists only what it draws on first render, by the same rule the widget applies:
 *   Alert    the `actions` buttons, always drawn at the alert's end (or under it)
 *   ButtonGroup, Filters, PageHeader   items: every one is drawn at once (a PageHeader's are its action buttons)
 *   Card     cover, extraRefId, items (afterCard moves some of them below the card), footer items
 *   Col, Flex, Row   items
 *   Collapse the bodies of the panels open on first render (collapsePanels.openByDefault), and every panel's header extraRefId
 *   Layout   header, content, footer, headerContext, the sider's body and its expanded header (collapsedHeader
 *            replaces it only once collapsed, which is not known before render), and its `effects`
 *            (always mounted, in a hidden host: the Theme)
 *   Table    the `widget` cells of the rows on its first page; NOTHING in virtual mode, which draws
 *            only the rows in view
 *   Tabs     the active pane: the item `?tab=` names (by key, label or resource, case-insensitive: as the Tabs widget matches it), else the first
 *   Timeline every item's child: a timeline draws all its items at once
 * Any other kind prefetches nothing: a Menu's items name PAGES, which are routes, not children. Kinds that draw children
 * only SOMETIMES are left out on purpose, since a read ahead of time would be one nobody needed: a Dropdown (its entries
 * once it is open), a Drawer and a Modal (their body once opened), Steps (only the current step on a narrow screen), a
 * List (the rows of the page in view, and its own pagination).
 * A kind's test asserts that what its widget mounts equals what it declares here, so the two cannot
 * drift apart.
 *
 * A widget whose data says `hidden: true` (declared by Card) draws nothing, so it draws no child.
 *
 * Pure, and imports no widget component: the hook layer reads it, and widgets import the hooks.
 */
import { openByDefault, panelKey } from '../../widgets/Collapse/collapsePanels'
import { shouldVirtualize } from '../../widgets/Table/tablePagination'
import { tabNamesOf } from '../../widgets/Tabs/tabNames'

type Data = Record<string, unknown>

const asRecord = (value: unknown): Data | undefined =>
  (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : undefined)

/** The `resourceRefId` of each `{ resourceRefId }` in a list. */
const refIdOf = (item: unknown): string[] => {
  const id = asRecord(item)?.resourceRefId
  return typeof id === 'string' && id ? [id] : []
}
const refIds = (list: unknown): string[] => (Array.isArray(list) ? list.flatMap(refIdOf) : [])

/** A slot that holds a resourceRefId string. */
const refId = (value: unknown): string[] => (typeof value === 'string' && value ? [value] : [])

const items = (data: Data): string[] => refIds(data.items)

const collapse = (data: Data): string[] => {
  const panels = (Array.isArray(data.items) ? data.items : []) as Parameters<typeof openByDefault>[0]
  const defaultActiveKey = Array.isArray(data.defaultActiveKey) ? (data.defaultActiveKey as string[]) : undefined
  const open = new Set(openByDefault(panels, defaultActiveKey))
  // A panel's header (its `extraRefId`) is drawn whether the panel is open or not; its body only when open.
  return panels.flatMap((panel, index) => [...refId(panel.extraRefId), ...(open.has(panelKey(panel, index)) ? refId(panel.resourceRefId) : [])])
}

const layout = (data: Data): string[] => {
  const sider = asRecord(data.sider)
  const effects = Array.isArray(data.effects) ? data.effects.flatMap((effect) => refId(effect)) : []
  return [...refId(data.header), ...refId(data.headerContext), ...refId(data.content), ...refId(data.footer), ...refId(sider?.resourceRefId), ...refId(sider?.header), ...effects]
}

const table = (data: Data): string[] => {
  // `dataSource`, or the legacy `data` it was renamed from (Table.type: still accepted).
  const legacy = Array.isArray(data.data) ? data.data : []
  const rows = Array.isArray(data.dataSource) ? data.dataSource : legacy
  if (shouldVirtualize(rows.length)) { return [] }
  const pagination = asRecord(data.pagination)
  const pageSize = typeof pagination?.pageSize === 'number' ? pagination.pageSize : undefined
  const current = typeof pagination?.current === 'number' ? pagination.current : 1
  const visible = pageSize ? rows.slice((current - 1) * pageSize, current * pageSize) : rows
  // Only a `widget` cell mounts its child (Table.tsx: `case 'widget'` -> RefChild).
  const widgetCell = (cell: unknown): string[] => (asRecord(cell)?.kind === 'widget' ? refId(asRecord(cell)?.resourceRefId) : [])
  return visible.flatMap((row) => (Array.isArray(row) ? row.flatMap(widgetCell) : []))
}

const tabs = (data: Data, search: URLSearchParams): string[] => {
  const list = Array.isArray(data.items) ? data.items : []
  const requested = search.get('tab')?.trim().toLowerCase()
  const index = requested ? list.findIndex((item) => tabNamesOf(asRecord(item) ?? {}).includes(requested)) : -1
  return refId(asRecord(list[index >= 0 ? index : 0])?.resourceRefId)
}

const card = (data: Data): string[] => [...refId(data.cover), ...refId(data.extraRefId), ...items(data), ...refIds(data.footer)]

const alert = (data: Data): string[] => refIds(data.actions)

const BY_KIND: Readonly<Record<string, (data: Data, search: URLSearchParams) => string[]>> = {
  Alert: alert,
  ButtonGroup: items,
  Card: card,
  Col: items,
  Collapse: collapse,
  Filters: items,
  Flex: items,
  Layout: layout,
  PageHeader: items,
  Row: items,
  Table: table,
  Tabs: tabs,
  Timeline: items,
}

/**
 * The children a widget of `kind` draws that MAY NOT EXIST, by resourceRefId: a Layout's `effects`
 * (the tenant Theme is absent until an admin first saves one). Their 404 is an answer, not a cold
 * informer: it is not retried and renders nothing (WidgetRenderer `optional`). [] for any other kind.
 */
export const optionalChildRefIds = (kind: string, widgetData: unknown): string[] => {
  const data = asRecord(widgetData)
  return kind === 'Layout' && data && Array.isArray(data.effects) ? data.effects.flatMap((effect) => refId(effect)) : []
}

/** The resourceRefIds a widget of `kind` draws on first render, given its widgetData; [] for any other kind. */
export const renderedChildRefIds = (kind: string, widgetData: unknown, search: URLSearchParams): string[] => {
  const data = asRecord(widgetData)
  const rule = BY_KIND[kind]
  // A widget that says `hidden: true` draws nothing, so it draws no child: none of its reads is started (widgets/WidgetRenderer).
  if (data?.hidden === true) { return [] }
  return data && rule ? [...new Set(rule(data, search))] : []
}
