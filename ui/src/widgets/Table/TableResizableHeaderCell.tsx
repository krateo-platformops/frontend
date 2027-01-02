import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type SyntheticEvent, type ThHTMLAttributes } from 'react'

import { t, useTranslation } from '../../i18n'

import styles from './Table.module.css'
import { clampColumnWidth, DEFAULT_COLUMN_WIDTH, KEYBOARD_STEP, KEYBOARD_STEP_LARGE, MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH } from './tableColumnResize'
import TimeZoneToggle from './TimeZoneToggle'

/** What Table hands a header cell (through `onHeaderCell`) so it can be resized. */
export type ColumnResize = {
  /** The column's `valueKey`, set on the th so Table can measure every column when a resize starts. */
  columnKey: string
  /** The column's title, for the handle's accessible name. */
  label: string
  /** The column's own `minWidth`, a floor a resize keeps to along with MIN_COLUMN_WIDTH. */
  minWidth?: number
  /** The column's width now, px, when the layout or a resize set one. Only feeds the handle's aria-valuenow, which falls back to the width the th has on screen. */
  width?: number
  /**
   * A resize is starting: Table pins every column to the width it has on screen (so the table does
   * not jump when it turns fixed-layout) and returns this column's width, the one the resize moves from.
   */
  begin: () => number
  /** The column's new width. `commit` is true when the resize is done, and Table keeps it for next time. */
  change: (width: number, commit: boolean) => void
  /** Hand every column back to the table's own sizing and forget the widths kept for it. */
  reset: () => void
}

/** What Table hands a header cell (through `onHeaderCell`) for a column with `timeZoneToggle`: its zone now and how to flip it. */
export type ColumnZone = { onToggle: () => void; utc: boolean }

type Props = ThHTMLAttributes<HTMLTableCellElement> & { exportControl?: ReactNode; resize?: ColumnResize; zone?: ColumnZone }

type Drag = { pointerId: number; startWidth: number; startX: number; width: number }

/** The outer part of the handle, px, which is nothing but the handle: a press there never sorts, and a double-click resets the widths. */
const GRIP = 8

/** How far a pointer moves before a press on the rest of the handle, over the title, is a drag and not a click on the title. */
const DRAG_FROM = 3

/** Keeps an event on the handle away from the th, whose click and Enter toggle the column's sort. */
const stop = (event: SyntheticEvent) => { event.stopPropagation() }

/**
 * antd Table header cell (`components.header.cell`) with a resize handle on its right edge (#556):
 * a reader who cannot read a cut-off cell reaches for the column's border, so the border is where
 * the control is.
 *
 * The handle is a focusable vertical separator, the WAI-ARIA window-splitter pattern: dragged with a
 * pointer, or focused (it is a tab stop, drawn with the portal's `*:focus-visible` ring) and moved
 * with ArrowLeft/ArrowRight, Shift for bigger steps. A double-click hands the table back its own
 * sizing. Every event on it stops at the handle: the th underneath is the sort control, and a drag
 * that ended in a click, or an Enter on the handle, must not re-sort the rows. The one exception is a press
 * without a drag on the part of the handle that lies over the title and the sort arrow: that is a click on them.
 *
 * A th that antd renders without a `resize` (the scrollbar gutter of a fixed header, a column group)
 * stays exactly the plain th it was.
 */
const TableResizableHeaderCell = ({ children, exportControl, resize, zone, ...props }: Props) => {
  useTranslation()
  const drag = useRef<Drag | null>(null)
  // A press over the title that has not become a drag yet; while it has not, its click is the header's.
  const press = useRef<{ pointerId: number; startX: number } | null>(null)
  const overTitle = useRef(false)
  const cell = useRef<HTMLTableCellElement>(null)
  // The th's width on screen, for a column nobody gave a width (an auto-layout table): a separator
  // must carry aria-valuenow, and the width the reader sees is the honest value. Kept current as the
  // table's container moves; 0 where nothing is laid out (jsdom).
  const [measured, setMeasured] = useState(0)
  useLayoutEffect(() => {
    const element = cell.current
    if (!element) { return }
    const measure = () => { setMeasured(Math.round(element.offsetWidth)) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [])

  // A column with `timeZoneToggle`: the title and its sort control, then the zone switch (a real button, here and not in the
  // column's title, which antd also copies into its aria-hidden measuring row).
  const titled = zone ? <TimeZoneToggle onToggle={zone.onToggle} utc={zone.utc}>{children}</TimeZoneToggle> : children
  // The table's export control, in the last column's header: after the title, which keeps the room and ellipsizes first. Its click and
  // Enter/Space stop here, since the th's own click sorts the column.
  const content = exportControl
    ? (
      <div className={styles.exportHeader}>
        <div className={styles.exportTitle}>{titled}</div>
        <span className={styles.exportSlot} onClick={stop} onKeyDown={stop} role='presentation'>{exportControl}</span>
      </div>
    )
    : titled

  if (!resize) { return <th {...props}>{content}</th> }

  const { begin, change, columnKey, label, minWidth, reset, width } = resize

  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) { return }
    // No text selection and no focus steal while dragging; the th's own pointer handling never sees it.
    event.preventDefault()
    event.stopPropagation()
    overTitle.current = event.currentTarget.getBoundingClientRect().right - event.clientX > GRIP
    if (overTitle.current) {
      press.current = { pointerId: event.pointerId, startX: event.clientX }
    } else {
      const startWidth = begin()
      drag.current = { pointerId: event.pointerId, startWidth, startX: event.clientX, width: startWidth }
    }
    // Capture keeps the moves coming to the handle while the pointer is over other columns or off the
    // table altogether, and the click that ends the drag lands on the handle, not on a th to sort.
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const onPointerMove = (event: PointerEvent<HTMLSpanElement>) => {
    const { current: pressed } = press
    if (pressed?.pointerId === event.pointerId && Math.abs(event.clientX - pressed.startX) >= DRAG_FROM) {
      press.current = null
      overTitle.current = false
      const startWidth = begin()
      drag.current = { pointerId: event.pointerId, startWidth, startX: pressed.startX, width: startWidth }
    }
    const { current } = drag
    if (current?.pointerId !== event.pointerId) { return }
    const next = clampColumnWidth(current.startWidth + event.clientX - current.startX, current.startWidth, minWidth)
    if (next === current.width) { return }
    current.width = next
    change(next, false)
  }

  const endDrag = (event: PointerEvent<HTMLSpanElement>) => {
    press.current = null
    const { current } = drag
    if (current?.pointerId !== event.pointerId) { return }
    drag.current = null
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) { event.currentTarget.releasePointerCapture(event.pointerId) }
    change(current.width, true)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    event.stopPropagation()
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') { return }
    event.preventDefault()
    const startWidth = begin()
    const step = (event.shiftKey ? KEYBOARD_STEP_LARGE : KEYBOARD_STEP) * (event.key === 'ArrowRight' ? 1 : -1)
    change(clampColumnWidth(startWidth + step, startWidth, minWidth), true)
  }

  const valueMin = Math.max(MIN_COLUMN_WIDTH, minWidth ?? 0)
  // Inside [min, max] the separator announces: a column the layout left narrower than the floor
  // (an icon column) is reported at the floor, which is where a step would start from.
  const valueNow = Math.min(MAX_COLUMN_WIDTH, Math.max(valueMin, width ?? (measured || DEFAULT_COLUMN_WIDTH)))

  return (
    <th {...props} data-column-key={columnKey} ref={cell}>
      {content}
      {/* A focusable separator is an interactive widget in ARIA 1.2 (the window splitter), with a value
          it moves; jsx-a11y still files `separator` under the non-interactive roles. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <span
        aria-label={t('app.widgets.table.resize', { label })}
        aria-orientation='vertical'
        aria-valuemax={MAX_COLUMN_WIDTH}
        aria-valuemin={valueMin}
        aria-valuenow={valueNow}
        className={styles.resizeHandle}
        onClick={(event) => { if (!overTitle.current) { stop(event) } }}
        onDoubleClick={(event) => {
          event.stopPropagation()
          if (!overTitle.current) { reset() }
        }}
        onKeyDown={onKeyDown}
        onLostPointerCapture={endDrag}
        onPointerCancel={endDrag}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        role='separator'
        tabIndex={0}
      />
    </th>
  )
}

export default TableResizableHeaderCell
