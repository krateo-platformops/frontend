import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Table as AntdTable, Progress, Tag, theme, Typography } from 'antd'
import type { TablePaginationConfig } from 'antd'
import type { TableRef } from 'antd/es/table'
import { useCallback, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { useFilter } from '../../components/FiltesProvider/FiltersProvider'
import { menuTriggerOverhang } from '../../components/MenuKeyboard/menuTrigger'
import RefChild, { refChildState } from '../../components/RefChild'
import { RowActionControls, useFireRowAction, useServiceUnavailable, visibleRowActions } from '../../components/RowActions'
import { findAction } from '../../components/RowActions/RowActions'
import TimeText from '../../components/TimeText'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import { WidgetEmpty, WidgetError } from '../../components/WidgetStates'
import { targetFields } from '../../hooks/rowTarget'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { useLocale, useTranslation } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { getColorCode, getTagStyle, resolveTextColor } from '../../theme/palette'
import { spacing } from '../../theme/tokens'
import type { WidgetProps } from '../../types/Widget'
import { formatTime, timeFormOf } from '../../utils/dateFormat'
import { navigateOrExternal } from '../../utils/navigation'
import { hasTimeTokens, timeTokensAsText } from '../../utils/timeTokens'

import styles from './Table.module.css'
import type { Table as WidgetType } from './Table.type'
import TableCellTooltip from './TableCellTooltip'
import { type ColumnWidths, DEFAULT_COLUMN_WIDTH, measureHeaderWidths, readColumnWidths, writeColumnWidths } from './tableColumnResize'
import { columnLayout, isSentence, rowActionsColumnWidth } from './tableColumnWidths'
import { conditionPills } from './tableConditions'
import { columnHasNoValues, dimEmptyCells, dimmedHeader } from './tableDimEmpty'
import { buildExportRequest } from './tableExport'
import { exportColumnOf } from './tableExportColumn'
import TableExportControl from './TableExportControl'
import { foldedRowActions } from './tableFoldedActions'
import { decimalText, numberCellText } from './tableNumberFormat'
import { computeTablePagination, shouldVirtualize, VIRTUAL_SCROLL_Y } from './tablePagination'
import TableResizableHeaderCell, { type ColumnResize } from './TableResizableHeaderCell'
import { tableRowValues } from './tableRowValues'
import { secondaryLinesNode, withSecondary } from './tableSecondary'
import { sortOrderOf } from './tableServerSort'
import { EMPTY_CELL, getColumnSortProps } from './tableSorting'
import { splitStacked, stackedParts } from './tableStacked'
import { breakable } from './tableWrapBreaks'
import { useButtonLabelWidth } from './useButtonLabelWidth'
import { SIZE_COLUMN_ATTRIBUTE, useContentWidths } from './useContentWidths'
import { useRowKey } from './useRowKey'
import { useTableServerSort } from './useTableServerSort'
import { withCellLink } from './withCellLink'

export type TableWidgetData = WidgetType['spec']['widgetData']
type TableRow = NonNullable<TableWidgetData['dataSource']>[number]
type TableCell = TableRow[number]
type CellRender = (value: unknown, row: TableRow) => ReactNode

/** A cell's explicit `tooltip`, or undefined when it has none to show (absent or blank). */
const explicitTooltip = (cell: TableCell | undefined): string | undefined => (cell?.tooltip?.trim() ? cell.tooltip : undefined)

/** A percentage a cell sends, as a number in 0-100; anything else is 0. */
const percent = (value: number | undefined): number => (typeof value === 'number' && Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0)

/**
 * A cell's `indent`, in whole levels (0 when absent or not a positive number). Any cell kind may carry it: the
 * trace waterfall indents each span's name under the span that called it.
 */
const cellIndent = (cell: TableCell | undefined): number => (typeof cell?.indent === 'number' && cell.indent > 0 ? Math.floor(cell.indent) : 0)

/** One indent level, px: the spacing scale's `md` step. */
const INDENT_STEP = spacing.md

/**
 * A column's header. A ruler (`rulerStart`/`rulerEnd`): the scale of a waterfall column's bars, one label at each
 * end of the bars' track, in the header's face but as written (not upper-cased: "5.81 s", not "5.81 S"); the
 * title stays the column's name for assistive tech (and for resizing and export). Otherwise the title: in a
 * truncating table it wraps onto two lines rather than ellipsize, so a title's unit ("CPU request (m)") is not
 * the part that is cut (columnLayout sizes the columns for that), and past two lines it ellipsizes, full title on
 * hover; in any other table it ellipsizes on one line.
 */
const columnHeader = ({ rulerEnd, rulerStart, title }: { rulerEnd?: string; rulerStart?: string; title: string }, truncating: boolean): ReactNode => {
  if (rulerStart !== undefined || rulerEnd !== undefined) {
    return (
      <div className={styles.ruler}>
        <span className={styles.srOnly}>{title}</span>
        <span aria-hidden>{rulerStart}</span>
        <span aria-hidden>{rulerEnd}</span>
      </div>
    )
  }
  if (truncating) { return <span className={styles.headerWrap} title={title}>{title}</span> }
  return (
    <div className={styles.headerEllipsis}>
      <Typography.Text ellipsis={{ tooltip: true }}>
        {title}
      </Typography.Text>
    </div>
  )
}

/** The set with `key` in it when it was not, out of it when it was. */
const toggled = (set: ReadonlySet<string>, key: string): ReadonlySet<string> => {
  const next = new Set(set)
  if (!next.delete(key)) { next.add(key) }
  return next
}

/** --krateo-text-label-sm, px: the header's font size. */
const HEADER_FONT_SIZE = 11

/** Every header cell carries a resize handle (#556). Module-level, so antd sees the same components each render. */
const TABLE_COMPONENTS = { header: { cell: TableResizableHeaderCell } }

/**
 * The room a table with row actions keeps for its data, px, before the actions fold into a menu: about
 * one identifying column (a username, a name) at its readable width. Narrower than that beside the
 * pinned buttons and a reader sees buttons for a row they cannot name.
 */
const MIN_DATA_WIDTH = 160

/** Below this container width (px) a pager shows fewer page buttons: the range, prev, next and a page or two. */
const NARROW_PAGER_WIDTH = 480

/**
 * The `valueKey` of the stand-in column `rowActions` adds to the layout (columnLayout), so the text
 * columns share the container less the actions. No cell carries it, so it is never numeric or a tag.
 */
const ROW_ACTIONS_KEY = '\u0000rowActions'

type FireRowAction = (actionId: string, row: unknown, danger?: boolean) => Promise<void>

/**
 * The events that started inside a `rowActions` cell (#700). The cell marks them on the way up and
 * the row ignores what is marked, so NOTHING in that cell reaches `rowNavigateTo`: not its padding,
 * not the space between two buttons, not the kebab's dropdown. The dropdown is the reason this is a
 * mark and not a DOM `contains` check: antd renders it in a portal under <body>, outside the row's
 * DOM, but React still bubbles its events through the cell to the row.
 *
 * Marked rather than stopped: a native stopPropagation at the cell would also hide the event from
 * the window listeners antd's Dropdown closes itself with (a click elsewhere, Escape).
 */
const fromRowActions = new WeakSet<Event>()
const markFromRowActions = (event: { nativeEvent: Event }) => { fromRowActions.add(event.nativeEvent) }

const TableView = ({ deniedRefIds, exportRequestFor, failedRefs, fireRowAction, resourcesRefs, serverPagination, uid, widgetData }: WidgetProps<TableWidgetData> & { fireRowAction?: FireRowAction }) => {
  const serviceUnavailable = useServiceUnavailable()
  const { t } = useTranslation()
  const locale = useLocale()
  const { bordered, columns: allColumns = [], dataSource, emptyText, exportDisabledReason, exportIncompleteReason, exportable, fitContent, pagination, prefix, resizableColumns, rowActions, rowActionsDisplay, rowClickActionId, rowNavigateTo, rowSelectedKey, size } = widgetData
  // The table's own width, which the text columns of a truncating table share (columnLayout).
  const { ref: measureRef, width: containerWidth } = useMeasuredWidth<HTMLDivElement>()
  // `exportOnly` columns are for the export alone: the table draws, measures and sizes the others.
  // A column with `stackBelow` leaves the table's own columns while the table is narrower than that many px (a width not yet measured
  // stacks nothing): its value moves under the first text column of each row, behind the column's title and a colon, so a phone sees
  // every fact in the row instead of scrolling sideways to it.
  const { columns, stackHost, stackedColumns } = splitStacked(allColumns, containerWidth, dataSource?.[0])
  const data = dataSource ?? []
  const rowKey = useRowKey(dataSource)
  const { getFilteredData } = useFilter()
  // A header click, the order in force and what a screen reader hears about it (useTableServerSort.ts).
  const { hasServerSort, onSortChange, pageSort, serverSort, sortAnnouncement } = useTableServerSort({ columns, serverPagination, t })
  const navigate = useNavigate()
  const { token } = theme.useToken()
  const buttonLabelWidth = useButtonLabelWidth(token.fontSize)
  const tableElement = useRef<HTMLDivElement | null>(null)
  const tableRef = useCallback((table: TableRef | null) => {
    tableElement.current = table?.nativeElement ?? null
    measureRef(tableElement.current)
  }, [measureRef])
  // Widths the reader set by dragging a column's edge (#556), by valueKey, seeded from what this
  // viewer left on this table last time. The ref mirrors the state for the resize handlers, which
  // pin and change widths several times before React re-renders.
  const [columnWidths, setColumnWidths] = useState<ColumnWidths>(() => readColumnWidths(uid))
  const columnWidthsRef = useRef(columnWidths)
  // The columns with `timeZoneToggle` the reader turned to UTC; the others are in the viewer's zone.
  const [utcColumns, setUtcColumns] = useState<ReadonlySet<string>>(() => new Set())

  // Optional row → route navigation. `rowNavigateTo` is a path with `{valueKey}`
  // placeholders filled from that row's cells (e.g. "/compositions/{ns}/{name}").
  // When the WHOLE template is a single `{key}` placeholder, the cell holds a complete
  // pre-built route (the server precomputed a per-row branch — e.g. composition rows →
  // /compositions/.., others → /resources/..) so it's used VERBATIM, without encoding its
  // slashes. Multi-segment templates keep encoding each interpolated value as before.
  const wholeIsPlaceholder = /^\{[^}]+\}$/.test(rowNavigateTo ?? '')
  const buildRowPath = (row: NonNullable<TableWidgetData['dataSource']>[number]): string | undefined => {
    if (!rowNavigateTo) { return undefined }
    let missing = false
    const path = rowNavigateTo.replace(/\{([^}]+)\}/g, (_match, key: string) => {
      const value = row.find((cell) => cell.valueKey === key)?.stringValue
      if (value === undefined || value === '') {
        missing = true
        return ''
      }
      return wholeIsPlaceholder ? value : encodeURIComponent(value)
    })
    return missing ? undefined : path
  }

  // A cell's explicit `tooltip` wraps whatever its kind rendered, so one rule covers every kind and
  // no case of the switch below has to remember it. A cell without one gets the node back untouched:
  // no wrapper, no tab stop, the DOM it always had.
  //
  // It is the cell's ONLY tooltip. The column's own full-text-on-hover (antd `ellipsis.showTitle`)
  // is a native `title` rc-table lifts from a child whose children are a string; the Tooltip
  // element is not one, so that title is not set. The tag's own `title` backstop is dropped at its
  // render. A `widget` cell is wrapped only when its ref resolves: a denied ref renders nothing (a
  // tab stop on nothing would announce it), and a dangling ref's marker already carries the error
  // in its own Tooltip, which says more about that cell than any authored text.
  const withCellTooltip = (valueKey: string, render: CellRender): CellRender => (value, row) => {
    const node = render(value, row)
    const cell = row.find((candidate) => candidate.valueKey === valueKey)
    const tooltip = explicitTooltip(cell)
    if (!cell || !tooltip) { return node }

    switch (cell.kind) {
      case 'tag':
        return <TableCellTooltip display='tag' title={tooltip}>{node}</TableCellTooltip>
      case 'bar':
      case 'meter':
      case 'span':
        return <TableCellTooltip display='block' label={{ name: tooltip, role: 'group' }} title={tooltip}>{node}</TableCellTooltip>
      case 'conditions':
        return <TableCellTooltip display='block' title={tooltip}>{node}</TableCellTooltip>
      case 'icon':
        return <TableCellTooltip display='inline' label={{ name: tooltip, role: 'img' }} title={tooltip}>{node}</TableCellTooltip>
      case 'widget':
        if (cell.resourceRefId && refChildState(cell.resourceRefId, resourcesRefs, deniedRefIds, failedRefs) !== 'ok') { return node }
        return <TableCellTooltip display='inline' title={tooltip}>{node}</TableCellTooltip>
      default:
        return <TableCellTooltip display='inline' title={tooltip}>{node}</TableCellTooltip>
    }
  }

  let dataTable: TableWidgetData['dataSource'] = data
  if (prefix && data?.length > 0) {
    dataTable = getFilteredData(data, prefix) as TableWidgetData['dataSource']
  }

  const rowCount = dataTable?.length ?? 0

  const virtual = shouldVirtualize(rowCount)
  // antd Table cell inline padding: `padding` for large, `paddingXS` for middle and small.
  const cellInlinePadding = size === 'large' ? token.padding : token.paddingXS
  const cellPadding = 2 * cellInlinePadding + (bordered ? token.lineWidth : 0)
  // `sizeToContent`: the column's own width is what its widest cell and its header measure, in the viewer's language
  // (useContentWidths). It enters the layout as the column's px width, so the table stays fixed-layout and the other
  // columns, an ellipsis one among them, share what is left. A column with a `width` of its own keeps it.
  const sizedKeys = columns.filter(({ sizeToContent, width, wrap }) => sizeToContent && width === undefined && !wrap).map(({ valueKey }) => valueKey)
  const contentWidths = useContentWidths({ growOnly: virtual, keys: sizedKeys, locale, padding: cellPadding, rows: dataTable ?? [], table: tableElement })

  // TODO: check if this works with RESTAction, it should not be displayed
  if (!columns.length) {
    return (
      <WidgetError technical={t('app.widgets.table.no-columns')} />
    )
  }

  // Virtualize once the row set is large enough to matter. `virtual` bounds the
  // mounted <tr> nodes to the scroll viewport (VIRTUAL_SCROLL_Y) regardless of
  // dataSource size — the load-bearing fix for the 60K-row `/compositions` wedge.
  // antd requires a fixed numeric `scroll.y` for virtual mode.
  // `fitContent`: shrink columns to the container instead of the default horizontal scroll — a wide
  // cell then ellipsis-truncates (full text on hover) rather than pushing a scrollbar. Virtual tables
  // need a fixed scroll viewport, so fitContent only takes effect in the non-virtual (small) case.
  //
  // Both of those truncate cells, and a Tag is an atomic inline-block: the cell's text-overflow
  // cannot reach inside it, so a tag wider than its column was cut mid-word with no ellipsis
  // ("Underprovision" on a narrow Portal Builder preview). A column that renders tags therefore gets
  // a fixed width that fits its widest tag, and the table a numeric scroll.x (the sum of every
  // column's floor) — antd's own pairing: it fills the container when there is room and scrolls
  // horizontally when there is not. A numeric column is sized the same way, to its widest value, and
  // every sized column is at least wide enough for its header on two lines; the text columns share
  // what is left (columnLayout). A table with no tag or numeric column keeps exactly the layout it had.
  //
  // A VIRTUAL table keeps the tag column's width but not the scroll: it fits its container and the
  // other columns share what is left, ellipsized with the full text on hover. Its horizontal scroll
  // is the virtual list's own scrollbar, hidden at rest and drawn at the foot of the 640px viewport,
  // so a scrolling virtual table read as clipped ("Underprovisio" in a Portal Builder preview with
  // the Agentiko rail open, 151 pods) with nothing on screen to scroll it by.
  //
  // A virtual table is drawn as a header table and a separate virtual list of rows, lined up by
  // nothing but the column widths antd is handed. So EVERY column gets a width (columnLayout sizes
  // them all in virtual mode) and scroll.x is their exact sum. With `x: 'max-content'` (antd reads
  // it as 1) and the text columns squeezed below their `minWidth`, the header drew the squeezed
  // widths and the body each column's minWidth: on /reviews every cell from the second column on
  // started right of its header, 568px against 534px.
  const truncating = Boolean(fitContent) || virtual
  // The control is rendered ONLY when there is something to export and a URL to export from. An existing table with no
  // exportable column keeps the DOM it has always had.
  //
  // `exportable: false` switches the control off for a table that shows personal data: no button, no menu (this control is the
  // only way into an export). Absent or true keeps the behaviour above.
  //
  // It sits in the header of the row-actions column when there is one, else in a pinned trailing header cell of its own (tableExportColumn), not
  // on a line above the table (a bar holding only the download icon was a whole empty-looking line) and not at the end of the last data column,
  // where it scrolled away with that column.
  const exportControl = exportable === false || !exportRequestFor || buildExportRequest(allColumns, 'csv') === null
    ? null
    : <TableExportControl columns={allColumns} exportRequestFor={exportRequestFor} incompleteReason={exportIncompleteReason} lockedReason={exportDisabledReason} />

  // `rowActions` (#700) — only when the widget has a way to fire them (the Table wrapper below), so
  // a Table without them lays out, and renders, exactly as it did.
  const actionControls = fireRowAction && rowActions?.length ? rowActions : undefined
  const actionTokens = {
    // A small antd Button: its paddingInlineSM is a fixed `8 - lineWidth` per side, plus the border.
    buttonChrome: 2 * 8,
    buttonFontSize: token.fontSize,
    cellPadding,
    // The icon is a fixed-width Font Awesome one, 1.25em wide, and the button's gap before the label.
    iconWidth: token.fontSize * 1.25 + token.marginXS,
    kebabWidth: token.controlHeightSM,
    // The label as the browser draws it; the glyph estimate only where it cannot (buttonLabelWidth.ts).
    labelWidth: buttonLabelWidth,
    spaceGap: token.paddingXS,
  }
  // The column is as wide as the row whose buttons take the most room, not the sum of every action:
  // a table whose actions come and go by row (`visibleWhenKey`) needs the widest ROW. Counting all of
  // them made a pinned column of 338px where no row had more than two buttons.
  // Only rows that differ in which actions they show need measuring one by one.
  const rowActionSets = actionControls && actionControls.some((action) => action.visibleWhenKey !== undefined || action.disabledWhenKey !== undefined || targetFields(findAction(widgetData.actions, action.actionId)).length > 0) && dataTable?.length
    ? dataTable.map((row) => visibleRowActions(actionControls, (key) => row.find((cell) => cell.valueKey === key)?.stringValue, widgetData.actions, serviceUnavailable))
    : [actionControls ?? []]
  // No row shows any of the actions (each hidden by its own `visibleWhenKey`, as on a table whose rows carry a link only where one is configured):
  // the column holds at most the export control, so it is as wide as that control, and with none it is not drawn. It used to keep the width of every
  // action, which on a phone took a third of the table and the text beside it wrapped at half the box.
  const noRowShowsAction = Boolean(actionControls) && Boolean(dataTable?.length) && rowActionSets.every((set) => set.length === 0)
  const buttonsWidth = Math.max(0, ...rowActionSets.filter((set) => set.length).map((set) => rowActionsColumnWidth(set, 'buttons', actionTokens)))
  // C20 / G3: the identifying column is what lets a reader act on the right row. A pinned column of
  // buttons wider than the container less MIN_DATA_WIDTH covers it (a phone showed only Approve and
  // Reject, no one to approve), so there the verbs fold into the row's menu, which stays pinned at
  // the kebab's width. The author's `rowActionsDisplay` is the default, not a promise to overflow.
  const actionsDisplay = rowActionsDisplay === 'buttons' && containerWidth > 0 && buttonsWidth + MIN_DATA_WIDTH > containerWidth ? 'menu' : rowActionsDisplay
  const buttonsColumnWidth = buttonsWidth || (actionControls ? rowActionsColumnWidth(actionControls, 'buttons', actionTokens) : 0)
  // The buttons folded into the menu: the main actions stay beside the kebab and the links go into it, or all go in (tableFoldedActions.ts).
  const shownActions = actionControls && foldedRowActions(actionControls, rowActionsDisplay === 'buttons' && actionsDisplay === 'menu', (beside) => rowActionsColumnWidth(beside, 'menu', actionTokens) + MIN_DATA_WIDTH <= containerWidth)
  const controlOnlyWidth = exportControl ? token.controlHeightSM + cellPadding : 0
  const shownActionsWidth = shownActions && (actionsDisplay === 'buttons' ? buttonsColumnWidth : rowActionsColumnWidth(shownActions, actionsDisplay, actionTokens))
  const actionsWidth = noRowShowsAction ? controlOnlyWidth : shownActionsWidth
  // An export control with no row actions gets a pinned trailing cell of its own (tableExportColumn), as the verbs have; its width is the control plus the padding.
  const exportOnly = Boolean(exportControl) && !actionControls; const trailingWidth = actionsWidth ?? (exportOnly ? token.controlHeightSM + cellPadding : undefined)
  const layoutColumns = trailingWidth ? [...columns, { title: '', valueKey: ROW_ACTIONS_KEY, width: trailingWidth }] : columns
  const sizedColumns = layoutColumns.map((column) => (contentWidths[column.valueKey] === undefined ? column : { ...column, width: Math.max(contentWidths[column.valueKey], column.minWidth ?? 0) }))
  const layout = columnLayout(sizedColumns, dataTable ?? [], {
    cellFontSize: token.fontSize,
    cellPadding,
    fontSize: token.fontSizeSM,
    // --krateo-text-label-sm, the header's size (Table.module.css `.headerWrap`).
    headerFontSize: HEADER_FONT_SIZE,
    // antd's sorter icon is fontSizeSM wide with a marginXXS before it.
    sorterWidth: token.fontSizeSM + token.marginXXS,
    // antd Tag: tagPaddingHorizontal is a fixed 8px per side, border included.
    tagChrome: 2 * 8,
  }, { containerWidth, virtual })
  // Only a truncating table takes the computed widths; a max-content table sizes every column to
  // its content already. Alignment applies to every table.
  const widths = truncating ? layout.widths : []

  // Column resize (#556). Until a reader drags an edge the table is laid out exactly as above. The
  // first resize pins EVERY column to the width it has on screen and the table turns fixed-layout,
  // with a numeric scroll.x that is the sum of the columns: in an auto-layout table a column's
  // `width` is only a hint its content overrides, so a column could be widened but never narrowed,
  // and the other columns would reflow under the pointer as one moved. Fixed, each column is exactly
  // as wide as it was left; a table made wider than its container scrolls sideways (a fitContent
  // table too: the reader asked for the width), and one made narrower still fills it, antd spreading
  // the difference across the columns. A cell that does not fit its resized column wraps, or, in a
  // table that truncates, ellipsizes with the full text on hover, as before.
  //
  // A column with no width kept for it (one added since the widths were stored) starts from the
  // width the layout or its author gave it, else DEFAULT_COLUMN_WIDTH.
  const startWidth = (index: number): number => {
    const { minWidth, width } = columns[index]
    return widths[index] ?? (typeof width === 'number' ? width : undefined) ?? Math.max(minWidth ?? 0, DEFAULT_COLUMN_WIDTH)
  }
  // `resizableColumns: false` (the author's opt-out) removes the handles and ignores widths a reader
  // stored while the table was resizable, so the table lays out exactly as it did before #556.
  const resizable = resizableColumns !== false
  const resized = resizable && columns.some(({ valueKey }) => columnWidths[valueKey] !== undefined)
  const resizedWidth = (index: number): number => columnWidths[columns[index].valueKey] ?? startWidth(index)
  const resizedScrollX = resized ? columns.reduce((sum, _, index) => sum + resizedWidth(index), trailingWidth ?? 0) : 0

  const commitColumnWidths = (next: ColumnWidths, persist: boolean) => {
    columnWidthsRef.current = next
    setColumnWidths(next)
    if (persist) { writeColumnWidths(uid, next) }
  }
  // A resize is starting: every column gets a width it keeps, read off the page so nothing moves
  // when the table turns fixed. Already pinned columns keep theirs; a column the page has not laid
  // out (0px: jsdom, a hidden tab) takes its start width.
  const pinColumnWidths = (): ColumnWidths => {
    const { current } = columnWidthsRef
    if (columns.every(({ valueKey }) => current[valueKey] !== undefined)) { return current }
    const measured = measureHeaderWidths(tableElement.current)
    const pinned = Object.fromEntries(columns.map(({ valueKey }, index) => [valueKey, current[valueKey] ?? (measured[valueKey] || startWidth(index))]))
    commitColumnWidths(pinned, false)
    return pinned
  }
  const columnResize = (index: number): ColumnResize => {
    const { minWidth, title, valueKey } = columns[index]
    return {
      begin: () => pinColumnWidths()[valueKey],
      change: (width, commit) => { commitColumnWidths({ ...columnWidthsRef.current, [valueKey]: width }, commit) },
      columnKey: valueKey,
      label: title,
      minWidth,
      reset: () => { commitColumnWidths({}, true) },
      width: resized ? resizedWidth(index) : widths[index],
    }
  }

  const horizontalScroll = fitContent ? undefined : { x: 'max-content' as const }
  const truncatingScroll = truncating && layout.scrollX ? { x: layout.scrollX } : horizontalScroll
  // A virtual table's scroll.x is the sum of the widths its columns are given (layout.scrollX), so
  // its header and its rows lay out the same columns; a resize swaps in the resized sum below.
  const layoutScroll = virtual ? { x: layout.scrollX, y: VIRTUAL_SCROLL_Y } : truncatingScroll
  const scroll = resized ? { ...layoutScroll, x: resizedScrollX } : layoutScroll

  // Pagination: controlled server-side classic pager when the widget opts in
  // (serverPagination), else the CR's own pagination config (or none). See
  // computeTablePagination for the precedence + why virtual tables skip the
  // client pager.
  const paginationProp: TablePaginationConfig | false = computeTablePagination({ crPagination: pagination, rowCount, serverPagination })

  // `rowActions` (#700): List's own controls, in a trailing column, fired with THIS row's values.
  // The controls stop their click and their Enter/Space from reaching the row (RowActionControls),
  // and the row's onKeyDown takes only keys aimed at the row itself, so `rowNavigateTo` keeps
  // working everywhere else on the row and never fires from a control.
  const actionsColumn = actionControls && fireRowAction && !(noRowShowsAction && !exportControl)
    ? [{
      align: 'right' as const,
      // Pinned to the trailing edge (antd's sticky column), so the verbs stay in view when the table
      // is wider than its box. Measured in a browser (visual/tableRowActions.spec.ts): at phone width
      // a virtual table with two buttons put them 28px past its edge, where its hidden scrollbar
      // gave no sign there was anything to scroll to; max-content and fitContent tables put them
      // off-screen behind a horizontal scroll.
      fixed: 'right' as const,
      key: `${uid}-col-row-actions`,
      // The whole cell is outside the row's interaction (fromRowActions), and does not look like part
      // of it either: no pointer cursor over its padding.
      // With the menu button, the cell gives the button's 24px out of its own padding, so the button lies inside it and the column stays as wide.
      onCell: () => ({ className: styles.actionsCell, onClick: markFromRowActions, onKeyDown: markFromRowActions, style: actionsDisplay === 'menu' ? { paddingInline: cellInlinePadding - menuTriggerOverhang(token.controlHeightSM) } : undefined }),
      // The export control, when the table has one, sits in this header cell (TableResizableHeaderCell, as for a
      // data column: a button in the title would also be copied into antd's aria-hidden measuring row).
      onHeaderCell: exportControl ? () => ({ exportControl }) as HTMLAttributes<HTMLElement> : undefined,
      render: (_: unknown, row: TableRow) => (
        <RowActionControls
          display={actionsDisplay}
          onFire={(actionId, danger) => { void fireRowAction(actionId, tableRowValues(row), danger) }}
          rowActions={visibleRowActions(shownActions ?? actionControls, (key) => row.find((cell) => cell.valueKey === key)?.stringValue, widgetData.actions, serviceUnavailable)}
          // Small, so a row of buttons is no taller than a row of text (controlHeightSM is within
          // the cell's line). Measured in a browser: middle buttons made every row 49px against
          // 37.7px without them, and a virtual table — whose row estimate is a text row — opened
          // scrolled, its first row 12px under the header.
          size='small'
        />
      ),
      // A header cell with no name reads as an unlabelled column; the label is for assistive tech,
      // since the controls name themselves on sight.
      title: <span className={styles.srOnly}>{t('app.widgets.table.actions')}</span>,
      // A resized table is fixed-layout (#556): a column without a width there shares what the others
      // leave, so the actions take their measured width, counted in its scroll.x.
      width: truncating || resized ? actionsWidth : undefined,
    }]
    : []

  const exportColumn = exportColumnOf(uid, exportControl, exportOnly, trailingWidth)
  // The renderer of a column's cells: what the table draws in the column, and what a stacked column draws under the first one (stackedParts).
  const cellRendererOf = ({ color, dimEmpty, numberFormat, title, valueKey, wrap }: (typeof allColumns)[number], stacked = false) => dimEmptyCells(dimEmpty, valueKey, withCellTooltip(valueKey, withCellLink(valueKey, (_: unknown, row: TableRow) => {
    const cell = row.find((cell) => cell.valueKey === valueKey)

    if (!cell) {
      console.error('Table rendering error: cell is undefined')
      return <span>{EMPTY_CELL}</span>
    }

    const { arrayValue, booleanValue, color: cellColor, decimalValue, format, kind, label, numberValue, offsetPercent, resourceRefId, secondaryColor, secondaryLines, secondaryLinesMax, secondaryText, secondaryVariant, stringValue, type, widthPercent } = cell

    // A sentence wraps inside its cell (TBL-1) in a table that sizes columns to their content; a truncating
    // table keeps its one-line ellipsis. A `secondaryText` line is a sentence on the same terms.
    const wrapsAsSentence = (text: string | undefined): boolean => !truncating && isSentence(text ?? '')

    switch (kind) {
      case 'tag':
      // Per-row colored Tag (e.g. status Healthy/Failed/Pending). The color rides on
      // the cell so each row can differ. Resolved to the EXACT Petrol hex soft-tint
      // (not antd's preset palette) so the status pill is cyan/crimson/magenta/amber.
      //
      // `.tagCell` + `title` are the backstop for a label the column floor still under-measures:
      // the tag ellipsizes with its full text on hover, as an antd ellipsis cell does, instead
      // of being cut mid-word. An explicit `tooltip` replaces that title (withCellTooltip).
      //
      // `secondaryText` is the muted second line under the tag (a NotReady tag with its reason), on the
      // same terms as a string cell's: it wraps as a sentence, or ellipsizes with its text on hover in a
      // truncating table. Without one the cell is the bare tag, exactly as before.
      {
        const tag = <Tag className={styles.tagCell} style={getTagStyle(cellColor ?? color)} title={explicitTooltip(cell) ? undefined : stringValue && timeTokensAsText(stringValue)}>{withTimeTokens(stringValue) ?? EMPTY_CELL}</Tag>
        if (!secondaryText) { return tag }
        return withSecondary({ chipTitle: false, lineTitle: !explicitTooltip(cell), main: tag, secondaryColor, secondaryText, secondaryVariant, sentence: wrapsAsSentence(secondaryText) })
      }

      case 'bar': {
      // Reconciliation-rail gauge cell (desired-vs-actual): cyan CONVERGED fill to
      // `stringValue`%, + a state-coloured diagonal HATCH remainder (--rail-rem) + an
      // amber target-tick at 100% (`.railBar`). Mirrors the List `rail` variant.
        const pct = Number(stringValue)
        const barColor = getColorCode(cellColor ?? color)
        return (
          <div className={styles.railBar} style={{ '--rail-rem': barColor } as CSSProperties}>
            <Progress percent={Number.isFinite(pct) ? pct : 0} showInfo={false} size='small' strokeColor={getColorCode('cyan')} />
          </div>
        )
      }

      case 'meter': {
      // A quantity against its limit: a plain thin progress bar beneath the written reading. NOT `bar`
      // (the reconciliation gauge, with a hatched remainder and a target tick at 100%): a meter has no
      // goal at the end of it, so it draws neither, and carries colour only where the author flags an
      // exception (the neutral gray otherwise). The reading is the bar's accessible name; antd's Progress
      // brings role=progressbar and aria-valuenow.
        const pct = Number(stringValue)
        const value = Number.isFinite(pct) ? percent(pct) : 0
        const fill = getColorCode(cellColor ?? color ?? 'gray')
        return (
          <div className={styles.meter}>
            {label ? <span className={styles.meterLabel}>{label}</span> : null}
            <Progress aria-label={label || title} percent={value} showInfo={false} size={{ height: 4 }} strokeColor={fill} />
          </div>
        )
      }

      case 'span': {
      // A waterfall bar (the trace page's spans): it starts `offsetPercent` of the way along the cell
      // and is `widthPercent` long, never thinner than 2px so a span of a few microseconds still shows,
      // in the cell's colour (the column's, else the neutral grey). `stringValue` (the duration) is
      // written after it, in a fixed-width slot so every row's track lines up. Quarter rules behind
      // the bar read as the column title's scale ("0 … 5.81 s").
        const offset = percent(offsetPercent)
        const length = Math.min(percent(widthPercent), 100 - offset)
        return (
          <div className={styles.span}>
            <div aria-hidden className={styles.spanTrack}>
              <span
                className={styles.spanBar}
                style={{ background: getColorCode(cellColor ?? color ?? 'gray'), insetInlineStart: `min(${offset}%, calc(100% - 2px))`, width: `${length}%` }}
              />
            </div>
            {stringValue ? <span className={styles.spanValue}>{stringValue}</span> : null}
          </div>
        )
      }

      case 'conditions': {
      // The row's REAL status.conditions as small pills, each coloured by its own status —
      // replaces a single derived "Healthy/Drift" Tag, so every condition shows honestly.
      // Passed as a JSON string ([{type,status,color}]) in `stringValue` (avoids widening
      // the `arrayValue: string[]` cell type). The per-condition `color` is computed
      // SERVER-SIDE in jq (True=green / False=red / Unknown=gray, never cyan) — same nothing-hardcoded
      // pattern as the sibling `bar` cell's railState colour; the widget never maps
      // status→colour itself. A CR predating the field degrades gracefully to neutral gray. A pill's `type` may
      // be named by a catalog key (`typeKey`), resolved here because the JSON string is opaque to the tree walk.
        const conds = conditionPills(stringValue)
        if (!conds.length) { return <span>{EMPTY_CELL}</span> }
        return (
          <div className={styles.conditions}>
            {conds.map((cond, index) => <Tag key={index} style={getTagStyle(cond.color ?? 'gray')}>{cond.type}</Tag>)}
          </div>
        )
      }

      case 'icon':
        if (stringValue) { return <FontAwesomeIcon color={resolveTextColor(cellColor ?? color)} icon={stringValue as IconProp} /> }
        console.error('Table rendering error: icon value has incorrect format')
        return <span>{EMPTY_CELL}</span>

      case 'widget':
      // X4: these used to return the SAME empty mark this file renders at five other call sites
      // for a genuinely empty value, so a broken ref was indistinguishable from no data.
      // RefChild's inline density is a compact marker carrying the id in a tooltip — a full
      // Result here would destroy row height. Denied refs still render as nothing.
        if (!resourceRefId) {
          console.error('Table rendering error: widget resourceRefId not found')
          return <span>{EMPTY_CELL}</span>
        }

        return (
          <RefChild
            deniedRefIds={deniedRefIds} density='inline'
            failedRefs={failedRefs}
            label={t('app.widgets.noun.cell')}
            resourceRefId={resourceRefId}
            resourcesRefs={resourcesRefs}
          />
        )

      case 'jsonSchemaType':
        if (!type) {
          console.error('Table rendering error: jsonSchemaType cell missing type')
          return <span>{EMPTY_CELL}</span>
        }

        switch (type) {
          case 'string': {
          // Optional time form (utils/dateFormat): the RESTAction sends the ISO time, the cell writes it
          // as an age, an ago, a moment or a day in the viewer's zone, full date on hover and focus. The
          // raw value stays in the data (and sorts as a date); only the rendering changes. A cell's
          // explicit `tooltip` stays its only tooltip (withCellTooltip), so it gets the words alone.
            const textStyle = { color: resolveTextColor(cellColor ?? color) }
            const timeForm = timeFormOf(format)
            // A sentence wraps inside its cell (TBL-1) in a table that sizes columns to their content: one
            // unwrapped sentence (a proposal's evidence, a controller's next step) made the table several
            // times its container's width, and the sentence that mattered was the one cut. A truncating
            // table keeps its one-line ellipsis. A `secondaryText` line is a sentence on the same terms.
            let main: ReactNode
            if (!stringValue) {
              main = <span style={textStyle}>{EMPTY_CELL}</span>
            } else if (timeForm && !explicitTooltip(cell)) {
              main = <TimeText form={timeForm} options={utcColumns.has(valueKey) ? { timeZone: 'UTC' } : undefined} style={textStyle} value={stringValue} />
            } else {
              const text = timeForm ? formatTime(stringValue, timeForm, utcColumns.has(valueKey) ? { timeZone: 'UTC' } : undefined) : stringValue
              main = <span className={wrapsAsSentence(text) ? styles.sentence : undefined} style={textStyle}>{wrap && !virtual && !timeForm && !hasTimeTokens(text) ? breakable(text, stacked) : withTimeTokens(text)}</span>
            }
            const withLines = (body: ReactNode): ReactNode => {
              const linesNode = secondaryLinesNode(secondaryLines, secondaryLinesMax, (hidden) => t('app.widgets.table.more-lines', { n: hidden }))
              return linesNode ? <div className={styles.withLines}>{body}{linesNode}</div> : body
            }
            if (!secondaryText) { return withLines(main) }
            // The second text, where the cell has one (`secondaryVariant`: line, chip, tag, inline; tableSecondary). Each part
            // wraps or ellipsizes as the cell's text does; in a truncating table rc-table cannot title two lines, so
            // each carries its own full text on hover, unless the cell has its own `tooltip`, which stays its only one.
            const titled = truncating && !explicitTooltip(cell)
            return withLines(withSecondary({
              chipTitle: titled,
              lineTitle: !explicitTooltip(cell),
              main,
              mainTitle: titled && typeof stringValue === 'string' && !timeForm ? stringValue : undefined,
              secondaryColor,
              secondaryText,
              secondaryVariant,
              sentence: wrapsAsSentence(secondaryText),
            }))
          }
          // A cell's own `color` wins over its column's, as on every other kind of cell (#1538).
          case 'number':
          case 'integer':
            // `numberValue` is an integer in the CRD, so a `type: number` with a fraction comes as `decimalValue`
            // ("value if type = number or decimal"), which was shown as a dash (#1538).
            return <span style={{ color: resolveTextColor(cellColor ?? color) }}>{numberCellText({ decimalValue, locale, numberFormat, numberValue })}</span>
          case 'decimal':
            return <span style={{ color: resolveTextColor(cellColor ?? color) }}>{decimalValue ? decimalText(numberFormat, decimalValue, locale) : EMPTY_CELL}</span>
          case 'boolean':
            return <span style={{ color: resolveTextColor(cellColor ?? color) }}>{booleanValue !== undefined ? String(booleanValue) : EMPTY_CELL}</span>
          case 'array':
            return <span style={{ color: resolveTextColor(cellColor ?? color) }}>{arrayValue ? arrayValue.join(', ') : EMPTY_CELL}</span>
          case 'null':
            return <span>{EMPTY_CELL}</span>
          default:
            console.error('Table rendering error: unknown jsonSchemaType')
            return <span>{EMPTY_CELL}</span>
        }

      default:
        console.error('Table rendering error: unknown kind')
        return <span>{EMPTY_CELL}</span>
    }
  }, (path) => navigateOrExternal(navigate, path))))

  const table = (
    <AntdTable
      bordered={bordered}
      columns={[...columns.map(({ color, dimEmpty, fixed, minWidth, numberFormat, rulerEnd, rulerStart, sizeToContent, sortKey, sortable, timeZoneToggle, title, valueKey, width, wrap }, index) => {
        // `wrap`: the cells run onto more lines instead of an ellipsis; not in a virtual table, whose rows are one line high.
        const wraps = Boolean(wrap) && !virtual
        const sized = Boolean(sizeToContent) && width === undefined && !wrap
        const sizedCell = { [SIZE_COLUMN_ATTRIBUTE]: valueKey, className: styles.sizedCell }
        return {
        // UX #13: inferred client-side sorting — an automatic `sorter` comparing
        // the RAW dataSource values (numeric / kubectl-age / ISO-date / string,
        // sniffed per column) + `align: 'right'` for numeric/age columns. No
        // default sortOrder: the server's jq order stays until a header click.
        //
        // A column with a ruler (`rulerStart`/`rulerEnd`, a waterfall) has no sorter: its rows are in the trace's
        // own order, and the sorter's icon would sit at the ruler's end, off the end of the bars' track.
        //
        // A column with a `sortKey` sorts on the SERVER instead: `sorter: true` makes antd draw the control and
        // report the click, and the rows stay in the order the data source sent. In a table that has any such
        // column every sortable column is controlled (`sortOrder`), because antd ignores the others otherwise.
          ...(rulerStart === undefined && rulerEnd === undefined && sortable !== false
            ? {
              ...(sortKey ? { sorter: true } : getColumnSortProps(dataTable, valueKey)),
              ...(hasServerSort ? { sortOrder: sortOrderOf({ sortKey, valueKey }, serverSort, pageSort) } : {}),
            }
            : {}),
          // Numbers right-align and text left-aligns, decided by the cells' kind (isNumericColumn), so
          // one placeholder cell cannot flip a column of numbers to the left.
          ...(layout.numeric[index] ? { align: 'right' as const } : {}),
          dataIndex: valueKey,
          // With fitContent, truncate an overflowing cell (full text on hover) instead of widening the
          // table — this is what lets the table fit the container without a horizontal scrollbar.
          //
          // A VIRTUAL table truncates too, because its rows must not grow taller than antd's row
          // estimate (listItemHeight). The virtual list corrects "scroll jump" by adding
          // (measured height − estimate) to scrollTop when the first row is measured alone, and a
          // wrapped pod name made that row ~60px taller: the list opened scrolled down, the first row
          // half under the header (Portal Builder recordings, krateo-system pods). A one-line row is
          // never taller than the estimate, so the correction can only clamp to 0. A virtual table's
          // columns have fixed widths that fit its container (columnLayout), so a cell that would
          // wrap is cut instead, with the full text on hover.
          ellipsis: (fitContent || virtual) && !wraps ? { showTitle: true } : undefined,
          key: `${uid}-col-${index}`,
          // Per-column sizing, straight through to antd (ColumnType.width / .minWidth). Both optional:
          // undefined leaves antd's own sizing exactly as it was, so no existing table moves.
          //
          // minWidth is usually the one you want. Under fitContent the table shrinks to its container,
          // so a fixed `width` on every column just re-creates the overflow it was meant to fix, while
          // a floor keeps one column readable and lets the rest flex around it.
          //
          // Not in a VIRTUAL table: there antd positions each body cell at the larger of width and
          // minWidth while the header table draws `width`, so a column squeezed below its minWidth (to
          // fit the container) or resized below it put every later cell right of its header. Its
          // minWidth is a floor columnLayout already sizes the column to, and `width` is the only one.
          minWidth: virtual ? undefined : minWidth,
          // `fixed`: pinned to that edge while the table scrolls sideways (antd's own, with the edge shadow as the cue that more
          // columns lie beyond). It does nothing in a table that does not scroll sideways.
          ...(fixed ? { fixed } : {}),
          // The resize handle's wiring, read by TableResizableHeaderCell; antd merges it with the
          // sorter's own th props. Cast: onHeaderCell is typed as plain th attributes. Without it
          // (resizableColumns: false) the cell renders a plain th, with no handle.
          // `indent` (any cell kind): the cell's content starts that many levels in, as the td's own inline-start
          // padding grows, so nothing is wrapped round the content (a truncating table's full-text-on-hover title,
          // which rc-table reads off the content, still works). A cell without one gets no style at all.
          onCell: (row: TableRow) => {
            const levels = cellIndent(row.find((cell) => cell.valueKey === valueKey))
            return {
              ...(levels ? { style: { paddingInlineStart: cellInlinePadding + levels * INDENT_STEP } } : {}),
              ...(sized ? sizedCell : {}),
              ...(wraps ? { className: styles.wrapCell } : {}),
            }
          },
          // The time-zone switch is the header CELL's (TableResizableHeaderCell), not part of the title: antd copies a
          // column's title into its hidden, aria-hidden measuring row, and a button there is a focusable control inside
          // a hidden element (axe aria-hidden-focus).
          onHeaderCell: resizable || timeZoneToggle || sized
            ? () => ({
              ...(sized ? sizedCell : {}),
              ...(resizable ? { resize: columnResize(index) } : {}),
              ...(timeZoneToggle ? { zone: { onToggle: () => { setUtcColumns(toggled(utcColumns, valueKey)) }, utc: utcColumns.has(valueKey) } } : {}),
            })
            : undefined,
          render: stackedParts(stackHost?.valueKey === valueKey ? stackedColumns.map((column) => ({ column, render: cellRendererOf({ ...column, wrap: true }, true) })) : [], cellRendererOf({ color, dimEmpty, numberFormat, title, valueKey, wrap }), containerWidth > 0 ? Math.max(0, containerWidth - cellPadding - (trailingWidth ?? 0)) : undefined),
          // The ruler, or the title (columnHeader); muted when the column is `dimEmpty` and holds nothing in any row; with `timeZoneToggle`, the switch of the column's zone is the header cell's.
          title: dimEmpty && columnHasNoValues(dataTable ?? [], valueKey)
            ? dimmedHeader(columnHeader({ rulerEnd, rulerStart, title }, truncating))
            : columnHeader({ rulerEnd, rulerStart, title }, truncating),
          // A `sizeToContent` column's measured width is the column's own, also where the layout sizes no column of its kind (the
          // layout only returns a width for a tag or a numeric column, and leaves any other fixed one to the column's `width`).
          width: resized ? resizedWidth(index) : widths[index] ?? (sized && contentWidths[valueKey] !== undefined ? Math.max(contentWidths[valueKey], minWidth ?? 0) : width),
        }
      }), ...actionsColumn, ...exportColumn]}
      components={TABLE_COMPONENTS}
      dataSource={dataTable}
      key={uid}
      // C14/C15: Table had NO empty-state handling — a possibly-empty dataSource went straight to
      // antd, whose unstyled default is the only thing a reader saw, and it is the one collection
      // widget that never routed through the shared state. Now a zero-row table reads the same as
      // an empty List or chart.
      //
      // `emptyText` (UX audit #19) is the author's sentence for why the table is empty and what to do;
      // without one the table says "No rows". Its `emptyTextKey` is resolved to text before this renders.
      // `hideWhenEmpty` (which List has) is deliberately NOT added here.
      // A page that says elsewhere why there are no rows lets the table compute `hidden` from its own answer (components/WidgetRenderer).
      locale={{ emptyText: <WidgetEmpty description={emptyText || t('app.widgets.table.no-rows')} /> }}
      onChange={hasServerSort ? onSortChange : undefined}
      onRow={rowNavigateTo || rowSelectedKey || rowClickActionId
        ? (row) => {
          // A SELECTED row (`rowSelectedKey`): its cell at that key reads "true". Drawn in the selected background and
          // announced: aria-selected is not allowed on role=button, which a row that navigates is, so that row says
          // aria-current instead; a row that does not navigate keeps aria-selected.
          const selected = Boolean(rowSelectedKey) && row.find((cell) => cell.valueKey === rowSelectedKey)?.stringValue === 'true'
          const path = rowNavigateTo ? buildRowPath(row) : undefined
          const mark = selected ? { className: styles.selectedRow } : {}
          // `rowClickActionId`: the row fires that action with its values (a drawer, a modal) instead of going to
          // `rowNavigateTo`. It only exists where the action dispatcher is mounted (a Table with such an id).
          const go = rowClickActionId && fireRowAction
            ? () => { void fireRowAction(rowClickActionId, tableRowValues(row)) }
            : path && (() => navigateOrExternal(navigate, path))
          if (!go) { return selected ? { ...mark, 'aria-selected': true } : {} }
          // a11y: a clickable row must be keyboard-operable — focusable (tabIndex),
          // announced as an actionable control (role=button), and activated by Enter/Space
          // (matching native button semantics). Previously mouse-click only.
          return {
            ...mark,
            ...(selected ? { 'aria-current': 'true' as const } : {}),
            onClick: (event: React.MouseEvent<HTMLElement>) => {
              // A click that started in the rowActions cell is not the row's (fromRowActions).
              if (fromRowActions.has(event.nativeEvent)) { return }
              go()
            },
            onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
              // Only a key aimed at the ROW activates it, as List's rows do. A focusable child — a
              // cell carrying a `tooltip`, a control in a `widget` cell — keeps its own keys. A key
              // from the rowActions cell is never the row's either, wherever it is aimed.
              if (event.target !== event.currentTarget || fromRowActions.has(event.nativeEvent)) { return }
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                go()
              }
            },
            role: 'button',
            style: { cursor: 'pointer' },
            tabIndex: 0,
          }
        }
        : undefined}
      // A narrow pager (a phone) keeps its range in one piece and shows fewer page buttons: the range
      // text wrapped ("1–8 of" / "48") and the buttons squeezed beside it (UX audit #63).
      pagination={paginationProp && { ...paginationProp, className: styles.pager, showLessItems: containerWidth > 0 && containerWidth < NARROW_PAGER_WIDTH }}
      ref={tableRef}
      // Only the virtual list reads a row by its key (useRowKey); a plain table draws every row in its place, as it always has.
      rowKey={virtual ? rowKey : undefined}
      scroll={scroll}
      size={size ?? 'middle'}
      tableLayout={resized ? 'fixed' : undefined}
      virtual={virtual}
    />
  )

  const body = table

  // Only a table with a server-sorted column carries the status line: every other table renders the tree it always has.
  return hasServerSort
    ? (
      <>
        {body}
        <span aria-live='polite' className={styles.srOnly} role='status'>{sortAnnouncement}</span>
      </>
    )
    : body
}

/**
 * A Table with `rowActions` or a `rowClickActionId` needs the action dispatcher (useHandleAction: the query client, the app
 * context, the router's routes). Only such a Table mounts it, so one without `rowActions` renders
 * exactly the tree it always has and needs nothing it did not need before.
 */
const TableWithRowActions = (props: WidgetProps<TableWidgetData>) => {
  const { deniedRefIds, resourcesRefs, widget, widgetData } = props
  // Mounted means loaded: WidgetRenderer shows its loading state until the widget's query has answered.
  const liveRows = { loaded: true, rows: () => (widgetData.dataSource ?? []).map(tableRowValues), version: widgetData.dataSource }
  const fireRowAction = useFireRowAction({ actions: widgetData.actions, deniedRefIds, liveRows, noun: 'table', resourcesRefs, widget })
  return <TableView {...props} fireRowAction={fireRowAction} />
}

const Table = (props: WidgetProps<TableWidgetData>) => (
  props.widgetData.rowActions?.length || props.widgetData.rowClickActionId ? <TableWithRowActions {...props} /> : <TableView {...props} />
)

export default Table
