import { CloseOutlined } from '@ant-design/icons'
import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Avatar, Card, List as AntdList, Button, Progress, Statistic, Tag, Tooltip, Typography } from 'antd'
import type { ListGridType } from 'antd/es/list'
import type { CSSProperties, ReactNode } from 'react'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { useOwnState } from '../../components/ChildReport'
import FitFigure, { figureText } from '../../components/FitFigure/FitFigure'
import { IconTile } from '../../components/IconTile'
import { RowActionControls, useFireRowAction, useServiceUnavailable, visibleRowActions } from '../../components/RowActions'
import { WidgetEmpty } from '../../components/WidgetStates'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { t, useLocale, useTranslation } from '../../i18n'
import { getColorCode, getTagStyle, inkOnFill } from '../../theme/palette'
import type { ResourcesRefs, Widget, WidgetActions } from '../../types/Widget'
import { isExternalUrl, navigateOrExternal } from '../../utils/navigation'
import { formatCount, formatWrittenNumber, separatorsOf } from '../../utils/numberSeparators'
import { pagerRange } from '../../utils/pagerRange'

import CaptionLinks from './CaptionLinks'
import { cardActionButtons } from './CardActionButtons'
import { CardDescription } from './CardDescription'
import fitGrid from './fitGrid'
import { itemAsShown, resolveAccent, resolveHighlight, resolveRow, type ItemTemplate, type ResolvedRow } from './itemTemplate'
import styles from './ListView.module.css'
import { ReservedActionSlot, widestActionSet } from './reservedActionSlot'
import { RowMeta } from './RowMeta'
import RowSideLink from './RowSideLink'
import { clipped, clippedText, isDetailRow, joinedTitle, rowDescription, slotLine, slotNode, subPrimaryNode, termFor, textNode, titleWithEnd } from './rowSlots'
import { statCardClass, statItemClass, statValueStyle } from './statTileClasses'
import { StatusGlyph } from './StatusGlyph'

/**
 * What a plain bar list's grid guarantees, mirrored from ListView.module.css `.barGrid`
 * (`grid-template-columns: fit-content(45%) minmax(64px, 1fr) max-content`, `column-gap` 12): the name
 * column is never wider than NAME_SHARE of the list, the track is never narrower than TRACK_MIN, the
 * label column is the longest label, and there are two gaps. The list stacks when, with the name column
 * at its widest, the track would fall under its floor: `(1 - NAME_SHARE) * width - gaps - label < TRACK_MIN`.
 * Names that are shorter only leave the track more room, so the grid never overflows where this says fit.
 */
const BAR_NAME_SHARE = 0.45
const BAR_TRACK_MIN = 64
const BAR_GRID_GAP = 12

/** Below this list width (px) the pager shows fewer page buttons: the range, prev, next and a page or two. Table's pager uses the same width. */
const NARROW_PAGER_WIDTH = 480

/**
 * The way into a row that navigates: a real link.
 *
 * A row used to be the control: `role="button"` and a tab stop on the `<li>` itself. A list item
 * may not take a role (axe `aria-allowed-role`), and once it does it is no longer a `listitem`, so
 * its `<ul>` holds a non-`<li>` child (axe `list`); a card tile that carries action buttons was a
 * button around buttons (axe `nested-interactive`). The row stays a plain `<li>` / card, and its
 * title is a link whose `::after` covers the whole row (the stretched-link pattern, ListView.module.css
 * `.rowLink`): the whole row is still the click target, and the keyboard, a screen reader and
 * "open in new tab" meet an ordinary link. Controls inside the row (the kebab, a card's buttons) sit
 * above the cover and keep their own click and key.
 *
 * A plain left click goes through the router (or opens an external URL in a new tab, as everywhere
 * else); a modified click or middle click is left to the browser, which is what an `href` is for.
 * A row with NO destination renders no link, so it is not a tab stop that does nothing. A row with a
 * destination but no title of its own gets a link with no visible text that covers the row (`.rowCover`),
 * named by the next text the row has (see `coverLabel`).
 */
const RowLink = ({ children, className, go, label, to }: { children?: ReactNode; className?: string; go: (path: string) => void; label?: string; to: string }) => {
  const external = isExternalUrl(to)
  return (
    <a
      aria-label={label}
      className={className ? `${styles.rowLink} ${className}` : styles.rowLink}
      href={to}
      onClick={(event) => {
        if (external || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return }
        event.preventDefault()
        go(to)
      }}
      {...(external ? { rel: 'noopener noreferrer', target: '_blank' } : {})}
    >
      {children}
    </a>
  )
}

/** A field of a List item's data (what a row action's `visibleWhenKey` reads); an item that is not an object has none. */
const rowField = (item: unknown, key: string): unknown => {
  if (!item || typeof item !== 'object') { return undefined }
  return (item as Record<string, unknown>)[key]
}

interface ListViewProps {
  items: unknown[]
  rowKey: string
  /** Maps a data element to a row (the serializable substitute for antd renderItem). */
  itemTemplate?: ItemTemplate
  /** Renders an element as a child widget (used when the element carries a resourceRefId). */
  renderChild?: (item: unknown, index: number) => ReactNode | null
  // antd List props (verbatim)
  grid?: ListGridType
  itemLayout?: 'horizontal' | 'vertical'
  size?: 'default' | 'large' | 'small'
  bordered?: boolean
  split?: boolean
  loading?: boolean
  header?: ReactNode
  footer?: ReactNode
  /** In-app route the footer opens; the footer is then a link, not a sentence pointing at one. */
  footerNavigateTo?: string
  /**
   * antd List pagination (serializable subset): presence enables client-side paging of the
   * delivered items (e.g. the ~400-card Marketplace grid). Server-side facet/search filters
   * shrink the array before it gets here, so antd clamps the current page into the filtered
   * range; a single-page result hides the pager (exception-only chrome).
   */
  pagination?: { pageSize: number; position?: 'top' | 'bottom' | 'both' }
  /** When there are no items, render nothing instead of the antd Empty placeholder (conditional-section gate). */
  hideWhenEmpty?: boolean
  /** The widget's action map (widgetData.actions); per-row `rowActions` reference ids in it. */
  actions?: WidgetActions
  /** The widget's resource refs, handed to useHandleAction when a row action fires. */
  resourcesRefs?: ResourcesRefs
  /** X2 — refs RBAC removed, so a row action on a denied ref reads as a denial, not a typo. */
  deniedRefIds?: string[]
  /** The full widget — jq context for action handling. */
  widget?: Widget
}

/**
 * `bar.tooltip`: a default row's bar label with the reason behind it (a reconciliation-rail row's
 * "No signal" names why it has none). The same `{path}` shape as the card variant's
 * `status.tooltip`, on the default row's own label.
 *
 * The label takes focus so the reason is reachable without a mouse (WCAG 2.1.1), and Escape closes
 * it where focus stays (1.4.13), as ArchitectureStateNode does. Keyboard focus only: a click
 * focuses the label too, but hover has already opened the tooltip, and one opened by the click's
 * focus would stay open after the pointer left. The row's onKeyDown ignores keys aimed at a child,
 * so Enter on the label does not navigate.
 */
const BarLabelTooltip = ({ color, label, title }: { color: string; label: string; title: string }) => {
  const [byFocus, setByFocus] = useState(false)
  const [byHover, setByHover] = useState(false)
  const open = byFocus || byHover
  return (
    <Tooltip onOpenChange={setByHover} open={open} title={title}>
      {/* C8 exception: not a control. A focusable label whose only key is Escape, to close the
          reason it discloses; antd links the open tooltip to it through aria-describedby. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <span
        className={`${styles.barLabel} ${styles.barLabelControl}`}
        onBlur={() => { setByFocus(false) }}
        onFocus={(event) => { setByFocus(event.currentTarget.matches(':focus-visible')) }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            event.stopPropagation()
            setByFocus(false)
            setByHover(false)
          }
        }}
        style={{ color }}
        tabIndex={0}
      >
        {label}
      </span>
    </Tooltip>
  )
}

/**
 * Domain-agnostic list presentation mirroring the antd `List` API. Each element
 * is rendered as a child widget (when `renderChild` returns a node for it) or as
 * an `List.Item.Meta` row via `itemTemplate`. Shared by the `List` widget and
 * `Notifications`.
 */
export const ListView = ({
  actions, bordered, deniedRefIds, footer, footerNavigateTo, grid, header, hideWhenEmpty, itemLayout = 'horizontal', itemTemplate, items, loading, pagination, renderChild, resourcesRefs, rowKey, size, split, widget,
}: ListViewProps) => {
  useTranslation()
  // `hideWhenEmpty` draws nothing; a container that asks (hideWhenEmpty on a Card, Flex or Row) is told, so it can go too.
  useOwnState(hideWhenEmpty && !loading && !items.length ? 'empty' : undefined)
  const locale = useLocale()
  const serviceUnavailable = useServiceUnavailable()
  const navigate = useNavigate()
  const { ref: measureRef, width: listWidth } = useMeasuredWidth<HTMLDivElement>()
  const listRoot = useRef<HTMLDivElement | null>(null)
  const listRef = useCallback((node: HTMLDivElement | null) => {
    listRoot.current = node
    measureRef(node)
  }, [measureRef])
  const [searchParams] = useSearchParams()
  // `?spotlight=<name>` highlights the matching card tile — used by a global-search hit for a
  // not-yet-installed blueprint, which routes to /marketplace?q=<name>&spotlight=<name>.
  const spotlight = searchParams.get('spotlight')
  // Fire a per-row action: look it up by id in the shared action map and dispatch it with
  // the row's data as customPayload (so one action definition serves every row).
  // `loading` is the widget's own "still resolving" flag; until it clears, the items are not the answer yet.
  const liveRows = { loaded: !loading, rows: () => items.map((item) => itemAsShown(itemTemplate, item) as Record<string, unknown>), version: items }
  const fireRowAction = useFireRowAction({ actions, deniedRefIds, liveRows, noun: 'list', resourcesRefs, widget })
  // A row action reads the item as the row shows it: the words a catalog key gives a slot, in the viewer's language (itemAsShown).
  const fireRow = (actionId: string, item: unknown, danger?: boolean) => fireRowAction(actionId, itemAsShown(itemTemplate, item), danger)
  const go = (path: string) => { navigateOrExternal(navigate, path) }
  const widestActions = widestActionSet(itemTemplate, items, (item, key) => rowField(item, key), actions, serviceUnavailable)
  // A row's text as its link when the row navigates; the text as it is when it does not (or has none:
  // a link with no words has no name, so a row with nothing to say is not made a link).
  const linked = (to: string | undefined, content: ReactNode, className?: string) => (
    to && content ? <RowLink className={className} go={go} to={to}>{content}</RowLink> : content
  )
  // The link of a row that has a destination but no title to make the link of: an unseen link that
  // covers the row, named by the next text the row has, else by the item's own name, else its address.
  const cover = (to: string | undefined, row: ResolvedRow, item: unknown) => {
    if (!to || row.primaryText) { return null }
    const name = rowField(item, 'name') ?? rowField(item, 'title')
    const label = row.subPrimaryText || row.secondaryText || row.subSecondaryText || row.description || (typeof name === 'string' ? name : '') || to
    return <RowLink className={styles.rowCover} go={go} label={label} to={to} />
  }

  // Chip mode (Marketplace facet chips) lays its items out as a wrapping pill row, not a
  // vertical split list.
  const isChips = itemTemplate?.rowVariant === 'chip'
  // A stats strip without an antd `grid` lays its tiles out as a wrapping CSS grid that fills the
  // row and reflows to fewer columns as the box narrows, rather than antd's one-per-row list.
  const isStatStrip = itemTemplate?.rowVariant === 'statistic' && !grid
  // Statistic tiles inside an antd `grid`: each tile fills the height of its row, so a tile with no caption is as high as its neighbours.
  const isStatGrid = itemTemplate?.rowVariant === 'statistic' && Boolean(grid)
  // A list of plain bar rows (name, track, label: no actions, no right-hand text, no antd `grid`) lays
  // them on ONE grid, so every track starts at the same x and the label column is as wide as the
  // longest label in the list. When that grid cannot fit the list's width the WHOLE list stacks: each
  // bar on its own line under its name, label under the track. Rows never mix the two in one list.
  // Rows that carry actions or right-hand text keep the per-row wrapping of `.barRow`.
  //
  // The choice is a function of two numbers that do not depend on the layout chosen: the list's width
  // and the longest label's natural width (a label is one line whatever box holds it, so its
  // scrollWidth is the same in the grid and stacked). So it cannot oscillate: a width gives one layout.
  const isBarGrid = Boolean(itemTemplate?.bar) && !grid && !itemTemplate?.rowVariant && !itemTemplate?.rowActions?.length
    && !itemTemplate?.secondaryText && !itemTemplate?.subSecondaryText
  const [longestBarLabel, setLongestBarLabel] = useState(0)
  useLayoutEffect(() => {
    const labels = isBarGrid ? listRoot.current?.querySelectorAll<HTMLElement>(`.${styles.barLabel}`) : undefined
    setLongestBarLabel(labels ? Math.max(0, ...[...labels].map((label) => label.scrollWidth)) : 0)
  }, [items, isBarGrid])
  const barsStacked = isBarGrid && listWidth > 0 && (1 - BAR_NAME_SHARE) * listWidth - 2 * BAR_GRID_GAP - longestBarLabel < BAR_TRACK_MIN
  let listClassName: string | undefined
  // The vertical gutter is the horizontal one, as `gutterGrid` (the CSS) takes the fixed margin away.
  const gutterRows = Boolean(grid) && !bordered && !isChips && typeof grid?.gutter === 'number'
  const fittedGrid = fitGrid(grid, Math.min(items.length, pagination?.pageSize ?? items.length))
  const rowGapGrid = fittedGrid && gutterRows ? { ...fittedGrid, gutter: [fittedGrid.gutter as number, fittedGrid.gutter as number] as [number, number] } : fittedGrid
  if (isChips) {
    listClassName = styles.chipList
  } else if (isStatStrip) {
    listClassName = styles.statList
  } else if (bordered && grid) {
    // A bordered list of grid tiles (the dashboard's Welcome block): antd's bordered-list item
    // padding is for rows, and inside a grid column it narrowed every card by 32px and left the
    // tiles touching the header line (UX review round 3). borderedGrid spaces them evenly.
    listClassName = styles.borderedGrid
  } else if (gutterRows) {
    // A grid that is not bordered spaces its rows by the same `gutter` as its columns: antd's own
    // row spacing is a fixed margin under each item, so the gutter only ever set the columns.
    // With a `header`, the first row also keeps the gutter under the header's line (.headedGrid).
    listClassName = header ? `${styles.gutterGrid} ${styles.headedGrid}` : styles.gutterGrid
  } else if (isBarGrid) {
    listClassName = barsStacked ? styles.barStacked : styles.barGrid
  }

  if (isStatGrid) { listClassName = listClassName ? `${listClassName} ${styles.statGrid}` : styles.statGrid }

  // M2 (approved motion set): in a chip row with exactly ONE active chip, the active background is
  // one pill behind the row that slides to the chip chosen next, instead of jumping. Measured from the
  // active chip's box. The FIRST measurement only places it: a row that remounts (a chip that
  // navigates and refetches the list) shows the new chip at once, and only a row that stays mounted
  // across the change slides. A resize re-places it without motion. Rows with none or several active
  // chips (filter bars) keep the plain primary chip. Off under reduced motion (the CSS).
  const activeChips = isChips ? items.filter((item) => Boolean((item as { active?: unknown } | null)?.active)).length : 0
  const slidingPill = isChips && activeChips === 1
  const chipFrame = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ height: number; left: number; moving: boolean; top: number; width: number } | undefined>(undefined)
  useLayoutEffect(() => {
    const frame = chipFrame.current
    if (!slidingPill || !frame) {
      setPill(undefined)
      return undefined
    }
    const place = (moving: boolean) => {
      const chip = frame.querySelector<HTMLElement>('[data-chip-active="true"]')
      if (!chip) { return }
      const frameBox = frame.getBoundingClientRect()
      const box = chip.getBoundingClientRect()
      setPill((previous) => ({ height: box.height, left: box.left - frameBox.left, moving: moving && previous !== undefined, top: box.top - frameBox.top, width: box.width }))
    }
    place(true)
    if (typeof ResizeObserver === 'undefined') { return undefined }
    // The pill is the active chip's box, so it follows every chip, not only the row's frame: a chip changes width after the first
    // measurement (the web font arrives, the count is wider, the selected chip is bold) and moves the ones after it.
    const observer = new ResizeObserver(() => { place(false) })
    observer.observe(frame)
    frame.querySelectorAll('.ant-list-item').forEach((chip) => { observer.observe(chip) })
    return () => { observer.disconnect() }
  }, [items, slidingPill])

  if (!loading && !items.length) {
    // Conditional-section gate: when the RA emits no items (the condition is false —
    // e.g. the user already owns compositions), render nothing instead of a "No data" box.
    return hideWhenEmpty ? null : <WidgetEmpty />
  }

  const list = (
    <AntdList
      bordered={bordered}
      className={listClassName}
      dataSource={items}
      footer={footer && footerNavigateTo
        // P12: a footer that says "see all →" is a way somewhere, so it is a real link — it takes
        // focus and Enter like one — rather than a sentence that only looks like it goes there.
        ? <Typography.Link href={footerNavigateTo} onClick={(event) => { event.preventDefault(); navigateOrExternal(navigate, footerNavigateTo) }}>{footer}</Typography.Link>
        : footer}
      grid={rowGapGrid}
      header={header}
      itemLayout={itemLayout}
      loading={loading}
      // One page is not passed to antd at all: a lone "1" pager is pure noise (chrome is exception-only), and
      // antd keeps the empty pager's container, with its 16px margin, under the last entry even when it hides the
      // pager itself. showTotal: the pager says how much there
      // is, "1–8 of 79" (PAG-1). undefined keeps the antd default (no pagination), so existing lists
      // are untouched.
      // A narrow pager (a phone) keeps its range in one piece and shows fewer page buttons: the range
      // text must not wrap ("1–8 of" / "48") nor the buttons squeeze beside it, as in Table's pager.
      pagination={pagination && items.length > pagination.pageSize ? { className: styles.pager, pageSize: pagination.pageSize, position: pagination.position, showLessItems: listWidth > 0 && listWidth < NARROW_PAGER_WIDTH, showTotal: pagerRange } : undefined}
      ref={listRef}
      renderItem={(item, index) => {
        const child = renderChild?.(item, index)
        if (child) {
          // Child-widget items (e.g. marketplace blueprint cards) become clickable
          // when the data element carries a `navigateTo` (whole-card → SPA route).
          const childNav = item && typeof item === 'object' ? (item as { navigateTo?: unknown }).navigateTo : undefined
          const navPath = typeof childNav === 'string' && childNav ? childNav : undefined
          return (
            // A child widget is another widget's own content, with no title of ours to link: the item is
            // a plain <li> with an unseen link over it, named by the item's own name (else its address).
            // The child's own controls stay above the link.
            <AntdList.Item
              className={navPath ? styles.clickable : undefined}
              key={`${rowKey}-${index}`}
            >
              {navPath && (
                <RowLink
                  className={styles.rowCover}
                  go={go}
                  label={[rowField(item, 'name'), rowField(item, 'title')].find((name): name is string => typeof name === 'string' && name !== '') ?? navPath}
                  to={navPath}
                />
              )}
              {child}
            </AntdList.Item>
          )
        }

        if (!itemTemplate) { return null }

        const row = resolveRow(itemTemplate, item)
        const navigates = Boolean(row.navigateTo)
        const coverLink = cover(row.navigateTo, row, item)
        const colorCode = getColorCode(row.color)
        const soft = `color-mix(in srgb, ${colorCode} 14%, var(--light-color))`

        let avatar: ReactNode
        if (itemTemplate.iconVariant === 'dot') {
          avatar = <span className={styles.dot} style={{ backgroundColor: colorCode, boxShadow: `0 0 0 3px ${soft}` }} />
        } else if (itemTemplate.iconVariant === 'inline' && row.icon) {
          // The glyph alone, in the row's colour, on the height of the text's first line: a check or a cross before a sentence.
          avatar = <span className={styles.inlineIcon} style={{ color: colorCode }}><FontAwesomeIcon icon={row.icon as IconProp} /></span>
        } else if (itemTemplate.iconVariant === 'tile' && row.icon) {
          avatar = <IconTile className={styles.tile} color={row.color} icon={row.icon as IconProp} />
        } else if (row.icon) {
          // The glyph's ink is chosen per fill (white or the dark ink, whichever reads), not the
          // Avatar's own ink: a CR can name any palette colour, and no one ink suits them all.
          avatar = <Avatar icon={<FontAwesomeIcon icon={row.icon as IconProp} />} style={{ backgroundColor: colorCode, color: inkOnFill(colorCode) }} />
        }

        // A card's icon tile beside two title lines (name, then tags) spans both, top to bottom. An
        // Avatar or a dot keeps its size and stays centred.
        const tileSpansTitles = itemTemplate.iconVariant === 'tile' && Boolean(row.icon) && Boolean(row.secondaryText || row.subPrimaryText)

        // Compact navigable filter pill (Marketplace facet chips): `primaryText` label +
        // optional `count`; solid/amber when the item's `active` flag is set. One chip per
        // element of the catalog RA's data-driven `categories` / `sources` array.
        if (itemTemplate.rowVariant === 'chip') {
          const { active: activeRaw, count, removable: removableRaw } = item as { active?: unknown; count?: number | string; removable?: unknown }
          const active = Boolean(activeRaw)
          const showCount = typeof count === 'number' || (typeof count === 'string' && count !== '')
          // `removable`: an ACTIVE FILTER in a filter bar, one chip per applied value. Its
          // `navigateTo` is the page's URL without that value (the RESTAction computes it from the
          // same extras the page was resolved from), and the chip says so: a trailing ✕ and the
          // name "Remove filter: <label>", so it is announced as what it does, not as the value.
          // Read only when true, so a chip that does not set it renders as it always did.
          const removable = removableRaw === true
          return (
            <AntdList.Item className={styles.chipItem} key={`${rowKey}-${index}`}>
              <Button
                aria-label={removable ? t('app.widgets.list.remove-filter', { name: row.primaryText }) : undefined}
                className={active && slidingPill ? `${styles.chip} ${styles.chipOnPill}` : styles.chip}
                data-chip-active={active ? 'true' : undefined}
                // antd's own close glyph, the one a closable antd Tag draws.
                icon={removable ? <CloseOutlined className={styles.chipRemove} /> : undefined}
                iconPlacement={removable ? 'end' : undefined}
                onClick={row.navigateTo ? () => navigateOrExternal(navigate, row.navigateTo) : undefined}
                size='small'
                // On the sliding pill (M2) the active chip is see-through, the pill behind it being its
                // fill: antd's text variant in the primary colour, with the on-primary ink. `type` is left
                // out there, because antd lets `type` override `variant`. Every other chip is unchanged.
                {...(active && slidingPill
                  ? { color: 'primary' as const, style: { color: 'var(--krateo-color-action-on-primary)' }, variant: 'text' as const }
                  : { type: active ? 'primary' as const : 'default' as const, variant: active ? 'filled' as const : 'outlined' as const })}
              >
                {row.primaryText}
                {showCount && <span className={styles.chipCount}>{formatCount(count, locale)}</span>}
              </Button>
            </AntdList.Item>
          )
        }

        // Stats-strip tile: an antd Card holding an antd Statistic (title = primaryText, value =
        // secondaryText) and a secondary caption (subPrimaryText). The strip is ONE widget fed by
        // one dataSource, so a page's numbers are one /call and one cache cell, not four CRs per
        // card. COLOUR IS EXCEPTION-ONLY: the value is tinted only when the template's `color`
        // resolves and the frame only when its `highlight` does. Both are the RESTAction's to say:
        // the tile never reads its value, and a healthy tile is the neutral ink. The caption carries the meaning too, so colour is
        // never the only signal (WCAG 1.4.1).
        if (itemTemplate.rowVariant === 'statistic') {
          const accent = resolveAccent(itemTemplate.color, item)
          const accentCode = accent ? getColorCode(accent) : undefined
          // A value that resolves empty is data-missing, not zero: a muted em-dash, as the
          // Statistic widget draws it, never a blank a reader takes for a real 0.
          const missing = row.secondaryText === ''
          const valueStyle = statValueStyle(missing, accentCode)
          // A figure fits its tile (FitFigure); a text keeps antd's own.
          const figure = missing ? undefined : figureText(row.secondaryText, locale)
          const fitted = figure === undefined ? {} : { formatter: () => <FitFigure text={figure} /> }
          // The icon is the title's, in the tile's own colour: decoration beside a word that says the same.
          // A tile that leads somewhere shows it at rest, not only on hover: a small arrow after the title (decoration; the link is the title).
          const goCue = navigates && row.primaryText ? <span aria-hidden className={styles.statGo}>→</span> : null
          const title = row.icon
            ? <span className={styles.statTitle}><FontAwesomeIcon aria-hidden icon={row.icon as IconProp} style={accentCode ? { color: accentCode } : undefined} />{linked(row.navigateTo, row.primaryText)}{goCue}</span>
            : <span className={styles.statTitle}>{linked(row.navigateTo, row.primaryText)}{goCue}</span>
          const borderless = itemTemplate.tileVariant === 'borderless'
          const framed = !borderless && resolveHighlight(itemTemplate, item)
          return (
            <AntdList.Item className={statItemClass(itemTemplate)} key={`${rowKey}-${index}`}>
              <Card
                className={statCardClass(itemTemplate, navigates)}
                hoverable={navigates}
                size='small'
                style={framed ? { borderColor: `color-mix(in srgb, ${accentCode ?? 'var(--text-color)'} 45%, var(--border-color))` } : undefined}
                {...(borderless ? { variant: 'borderless' as const } : {})}
              >
                {coverLink}
                <Statistic
                  {...separatorsOf(locale)}
                  styles={{ content: valueStyle }}
                  title={title}
                  value={missing ? '—' : row.secondaryText}
                  {...(row.times.secondaryText ? { formatter: () => slotNode(row, 'secondaryText') } : fitted)}
                />
                {row.subPrimaryText && <Typography.Text className={styles.statCaption} type='secondary'><CaptionLinks actions={actions} deniedRefIds={deniedRefIds} fire={(actionId) => { void fireRow(actionId, item) }} go={go} plain={slotNode(row, 'subPrimaryText')} row={row} template={itemTemplate} textNode={(text) => textNode(text, termFor(row, 'subPrimaryText'))} /></Typography.Text>}
              </Card>
            </AntdList.Item>
          )
        }

        // Tree row (detail Relations): a tight single-line mono row — status dot + Kind + muted
        // inline name + right-aligned colored state. NO `└─` connector: every row is a direct child
        // of the composition the page header already names, so a branch with no drawn parent read
        // as a broken tree (UX review round 3; the choice was removing it over adding a root row).
        if (itemTemplate.rowVariant === 'tree') {
          return (
            // Its own <li>, not an AntdList.Item: antd's Item picks block or flex layout by counting its
            // children (`ant-list-item-no-flex`), so a row with no state text, one child fewer, lost its
            // flex, its dot and its gaps. The row's layout is the row's own.
            <li
              className={`${styles.treeRow} ${navigates ? styles.clickable : ''}`}
              key={`${rowKey}-${index}`}
            >
              {coverLink}
              <span className={styles.treeDot} style={{ backgroundColor: colorCode, boxShadow: `0 0 5px 1px ${colorCode}` }} />
              <span className={styles.treeKind}>{linked(row.navigateTo, slotNode(row, 'primaryText'))}</span>
              {row.subPrimaryText && <span className={styles.treeName}>{slotNode(row, 'subPrimaryText')}</span>}
              {row.secondaryText && <span className={styles.treeState} style={{ color: colorCode }}>{slotNode(row, 'secondaryText')}</span>}
            </li>
          )
        }

        // Card tile (Marketplace catalog grid): render the row as a full antd Card —
        // icon-tile + name + version badge + category tag + 2-line description + a footer
        // of `rowActions` as VISIBLE buttons (first = primary), instead of a List.Item row
        // with a kebab. Whole-card click still navigates when the row carries `navigateTo`.
        if (itemTemplate.rowVariant === 'card') {
          const isSpotlit = Boolean(spotlight) && row.primaryText === spotlight
          const cardVisible = visibleRowActions(itemTemplate.rowActions ?? [], (key) => rowField(item, key), actions, serviceUnavailable)
          const cardActions = cardActionButtons(cardVisible, item, (actionId) => { void fireRow(actionId, item) })
          // `rowActionsDisplay: menu`, written by the chart, puts the same actions in a kebab at the end of the footer
          // (the default row's items, visibility and disabled reasons) in place of the buttons. Unset or `buttons`: the buttons.
          const cardKebab = itemTemplate.rowActionsDisplay === 'menu' && cardVisible.length > 0
            ? <RowActionControls display='menu' key='row-actions' onFire={(actionId, danger) => { void fireRow(actionId, item, danger) }} rowActions={cardVisible} />
            : null
          // Footer-left "Configure →" cue for clickable cards (mockup `.configure`); provider/ns moves right.
          const ctaCue = row.cardCta && navigates
            ? <span className={styles.cardCta}>{row.cardCta}<span className={styles.cardCtaArrow}>→</span></span>
            : null
          const provider = row.subSecondaryText ? <span className={styles.cardProvider}>{slotNode(row, 'subSecondaryText')}</span> : null
          return (
            <AntdList.Item className={styles.cardItem} key={`${rowKey}-${index}`}>
              <Card
                className={`${styles.tileCard} ${navigates ? styles.clickable : ''} ${isSpotlit ? styles.spotlight : ''}`}
                hoverable={navigates}
                size='small'
              >
                {coverLink}
                <div className={tileSpansTitles ? `${styles.cardTop} ${styles.cardTopTwoLine}` : styles.cardTop}>
                  {avatar}
                  <div className={styles.cardTitles}>
                    {/* Name alone on the first line; version badge + category tag share the meta line below it. */}
                    {row.navigateTo && row.primaryText
                      ? <RowLink className={styles.cardName} go={go} to={row.navigateTo}>{slotNode(row, 'primaryText')}</RowLink>
                      : <span className={styles.cardName}>{slotNode(row, 'primaryText')}</span>}
                    {(row.secondaryText || row.subPrimaryText || row.extraTag) && (
                      <div className={styles.cardMeta}>
                        {row.secondaryText && (
                          <Tag className={`${styles.tag} ${styles.cardCatTag}`} style={getTagStyle(row.secondaryTextColor ?? row.color)}>{clipped(row, 'secondaryText')}</Tag>
                        )}
                        {row.subPrimaryText && <span className={styles.verBadge}>{clipped(row, 'subPrimaryText')}</span>}
                        {row.extraTag && (
                          <Tag className={`${styles.tag} ${styles.cardCatTag}`} style={getTagStyle(row.extraTag.color)}>{clippedText(row.extraTag.text)}</Tag>
                        )}
                      </div>
                    )}
                  </div>
                  {/* At-a-glance status glyph (top-right) — e.g. the blueprint's CompositionDefinition Ready condition. */}
                  {row.status?.icon && (
                    <StatusGlyph color={getColorCode(row.status.color)} icon={row.status.icon as IconProp} reason={row.status.tooltip} />
                  )}
                </div>
                {/* No description, no band; a row's cards stay equal by the grid's stretching, the footer at the bottom. */}
                <CardDescription row={row} />
                {row.cardInstalled && (
                  <div className={styles.cardInstalled}>
                    {[t('app.widgets.list.installed-here', { version: row.cardInstalled.version }), row.cardInstalled.latest ? t('app.widgets.list.update-available', { version: row.cardInstalled.latest }) : ''].filter(Boolean).join(' · ')}
                  </div>
                )}
                {(cardActions.length > 0 || provider || ctaCue || cardKebab) && (
                  <div className={styles.cardFoot}>
                    {/* Footer-left: provider/ns. Right group: the "Configure →" cue + any action buttons
                        (arrow points toward the right edge). */}
                    {provider}
                    <div className={styles.cardFootActions}>
                      {ctaCue}
                      {itemTemplate.rowActionsDisplay === 'menu' ? cardKebab : cardActions}
                    </div>
                  </div>
                )}
              </Card>
            </AntdList.Item>
          )
        }

        const rowActions = visibleRowActions(itemTemplate.rowActions ?? [], (key) => rowField(item, key), actions, serviceUnavailable)
        // `subSecondaryPlacement: left` draws the line under `subPrimaryText`; unset or `right`, at the end of the row.
        // `subPrimaryPlacement: inline` puts `subPrimaryText` on the title's line ("Name · Met").
        const inlineSub = itemTemplate.subPrimaryPlacement === 'inline' && row.subPrimaryText !== ''
        const below = inlineSub ? undefined : subPrimaryNode(row, itemTemplate)
        // `detail`: the line is a detail of the row, drawn under `subPrimaryText` smaller, after an arrow, and the end text sits on the
        // title's line, so the sentence runs to the row's edge from its second line on.
        const detailRow = isDetailRow(row, itemTemplate)
        const underSub = itemTemplate.subSecondaryPlacement === 'left' || itemTemplate.subSecondaryPlacement === 'detail'
        const leftSubSecondary = underSub && row.subSecondaryText
        const endSubSecondary = underSub ? '' : row.subSecondaryText
        let secondaryNode: ReactNode = null
        if (row.secondaryText && itemTemplate.secondaryTextAsTag) {
          secondaryNode = <Tag className={styles.tag} style={getTagStyle(row.secondaryTextColor ?? row.color)}>{clipped(row, 'secondaryText')}</Tag>
        } else if (row.secondaryText) {
          secondaryNode = <span className={styles.stateText} style={{ color: colorCode }}>{slotNode(row, 'secondaryText')}</span>
        }

        // The kebab (`menu`, the default) or — `rowActionsDisplay: buttons` — the verbs on the row as
        // antd Buttons, for lists whose every row carries something the person came to do (Resume /
        // Discard on a draft). Shared with Table (components/RowActions). One List.Item action slot,
        // not one per button: antd draws a split bar between slots, which reads as a divider.
        const rowButtons = rowActions.length > 0 && itemTemplate.rowActionsDisplay === 'buttons'
        const reservedSlot = !rowActions.length && widestActions.length > 0 ? <ReservedActionSlot display={itemTemplate.rowActionsDisplay} key='row-actions-reserved' rowActions={widestActions} /> : null
        const rowActionControl = rowActions.length
          ? (
            <RowActionControls
              display={itemTemplate.rowActionsDisplay}
              key='row-actions'
              onFire={(actionId, danger) => { void fireRow(actionId, item, danger) }}
              rowActions={rowActions}
            />
          )
          : null

        // Reconciliation-rail row: the mockup's desired-vs-actual gauge. The FILL is cyan
        // (the CONVERGED %), and the un-filled remainder carries a state-coloured diagonal
        // HATCH (drift magenta / pending amber / fail crimson) via the --rail-rem CSS var —
        // honest now that healthPercent counts BOTH Ready+Synced (drift = 50%, so the gap is
        // real). The `line` variant keeps the plain state-coloured fill; the % label stays
        // state-coloured on both.
        const isRail = row.bar?.variant === 'rail'
        const barStateColor = getColorCode(row.bar?.color)
        const barLabel = row.bar ? formatWrittenNumber(row.bar.label, locale) : ''
        const barEl = row.bar
          ? (
            <div
              className={`${styles.bar} ${isRail ? styles.railBar : ''}`}
              style={isRail ? ({ '--rail-rem': barStateColor } as CSSProperties) : undefined}
            >
              <Progress
                // A bar is announced as its row: "Deployments: 3 of 4", not an unnamed progressbar.
                aria-label={[row.primaryText, barLabel].filter(Boolean).join(': ') || `${row.bar.percent}%`}
                percent={row.bar.percent}
                showInfo={false}
                size='small'
                strokeColor={isRail ? getColorCode('cyan') : barStateColor}
              />
              {barLabel && (row.bar.tooltip
                ? <BarLabelTooltip color={barStateColor} label={barLabel} title={row.bar.tooltip} />
                : <span className={styles.barLabel} style={{ color: barStateColor }} title={barLabel}>{barLabel}</span>)}
            </div>
          )
          : null

        const extraNode = (
          (row.secondaryText || endSubSecondary || row.trailingText || row.extraTag || row.link)
            ? (
              <div className={styles.extra}>
                {(endSubSecondary || row.trailingText) && (
                  // The end text and the trailing note share one line (a namespace, then its version).
                  <span className={styles.endLine}>
                    {endSubSecondary && <Typography.Text type='secondary'>{slotNode(row, 'subSecondaryText')}</Typography.Text>}
                    {row.trailingText && <Typography.Text className={styles.trailing} type='secondary'>{row.trailingText}</Typography.Text>}
                  </span>
                )}
                {(row.secondaryText || row.extraTag) && (
                  // Two pills sit side by side; one keeps the node it always had.
                  row.extraTag
                    ? (
                      <div className={styles.tagRow}>
                        {row.secondaryText && secondaryNode}
                        <Tag className={styles.tag} style={getTagStyle(row.extraTag.color)}>{clippedText(row.extraTag.text)}</Tag>
                      </div>
                    )
                    : secondaryNode
                )}
                {row.link && <RowSideLink go={go} link={row.link} />}
              </div>
            )
            : undefined
        )
        const titleNode = joinedTitle(linked(row.navigateTo, slotLine(row, 'primaryText', itemTemplate.ellipsis)), inlineSub ? subPrimaryNode(row, itemTemplate) : undefined)

        return (
          <AntdList.Item
            actions={rowActionControl ?? reservedSlot ? [rowActionControl ?? reservedSlot] : undefined}
            className={[navigates ? styles.clickable : '', rowButtons || (reservedSlot && itemTemplate.rowActionsDisplay === 'buttons') ? styles.actionsLast : '', row.bar ? styles.barRow : styles.wrapRow, detailRow ? styles.detailRow : ''].filter(Boolean).join(' ') || undefined}
            extra={detailRow ? undefined : extraNode}
            key={`${rowKey}-${index}`}
          >
            {coverLink}
            {/* Reconciliation-rail aggregate band: no avatar/label → let the bar span full width
                (a List.Item.Meta with empty title still claims ~half the row otherwise). */}
            {(avatar || row.primaryText || row.subPrimaryText || leftSubSecondary) && (
              <RowMeta
                avatar={avatar}
                description={rowDescription(row, itemTemplate, below)}
                regular={itemTemplate.primaryTextStrong === false}
                title={detailRow ? titleWithEnd(titleNode, extraNode) : titleNode}
              />
            )}
            {barEl}
          </AntdList.Item>
        )
      }}
      size={size}
      split={isChips ? false : split}
      style={header && gutterRows ? ({ '--list-gutter': `${(rowGapGrid?.gutter as [number, number])[0]}px` } as CSSProperties) : undefined}
    />
  )
  if (!slidingPill) { return list }
  return (
    <div className={styles.chipFrame} ref={chipFrame}>
      {pill ? (
        <span
          aria-hidden='true'
          className={pill.moving ? `${styles.chipPill} ${styles.chipPillMoving}` : styles.chipPill}
          style={{ height: pill.height, left: pill.left, top: pill.top, width: pill.width }}
        />
      ) : null}
      {list}
    </div>
  )
}
