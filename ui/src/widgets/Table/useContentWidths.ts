import { useEffect, useLayoutEffect, useState } from 'react'

/** The attribute that marks the cells (and the header cell) of a `sizeToContent` column, read here to measure them. */
export const SIZE_COLUMN_ATTRIBUTE = 'data-size-column'

export type ContentWidths = Record<string, number>

/** The width a column takes from this measurement: the one found, or, while only growing, the wider of it and the one it had. */
const valueOf = (before: number | undefined, found: number | undefined, growOnly: boolean): number | undefined => {
  if (found === undefined) { return before }
  return growOnly && before !== undefined ? Math.max(before, found) : found
}

/** The width (px) of everything inside `cell`: the box round its content, which a `nowrap` cell does not cut short. */
const contentWidth = (cell: Element, stopBefore?: Element | null): number => {
  const range = document.createRange()
  range.selectNodeContents(cell)
  // The resize handle sits inside the header cell, at its edge: it is not part of what the header says.
  if (stopBefore?.previousSibling) { range.setEndAfter(stopBefore.previousSibling) }
  return range.getBoundingClientRect().width
}

/**
 * Each cell's content at its INTRINSIC width, in px. A cell's own laid-out box is not that: a block-level child (a list of tags, a
 * time element) fills the column it is in, so reading it back returns the width the column already has and the column never shrinks;
 * and a header that has already wrapped reads as narrow as its wrapped lines. So, for the one synchronous read, each cell is told
 * not to wrap and each element it holds to be `max-content` wide, which is what the content needs and no more, in the table's own
 * styles (a copy outside the table would lose them), and every style is put back before anything paints. Only `style` attributes
 * change, which the table's DOM watcher (child list) does not see.
 */
const intrinsicWidths = (cells: Element[]): number[] => {
  const undo: Array<() => void> = []
  for (const cell of cells) {
    if (!(cell instanceof HTMLElement)) { continue }
    const wrap = cell.style.whiteSpace
    cell.style.whiteSpace = 'nowrap'
    undo.push(() => { cell.style.whiteSpace = wrap })
    for (const child of cell.children) {
      if (!(child instanceof HTMLElement)) { continue }
      const { maxWidth, width } = child.style
      child.style.width = 'max-content'
      child.style.maxWidth = 'none'
      undo.push(() => {
        child.style.width = width
        child.style.maxWidth = maxWidth
      })
    }
  }
  const widths = cells.map((cell) => contentWidth(cell, cell.matches('th') ? cell.querySelector('[role="separator"]') : null))
  for (const restore of undo) { restore() }
  return widths
}

/**
 * The widest content of each marked column, header included, in px: every mounted cell and the header cell, each measured as its
 * content at its intrinsic width (see intrinsicWidths). `padding` is the cell's own
 * inline padding, added once.
 */
export const measureContentWidths = (table: HTMLElement | null, keys: string[], padding: number): ContentWidths => {
  const widths: ContentWidths = {}
  if (!table) { return widths }
  const wanted = new Set(keys)
  const widest: ContentWidths = {}
  const cells = [...table.querySelectorAll(`[${SIZE_COLUMN_ATTRIBUTE}]`)].filter((cell) => wanted.has(cell.getAttribute(SIZE_COLUMN_ATTRIBUTE) ?? ''))
  const found = intrinsicWidths(cells)
  cells.forEach((cell, index) => {
    const key = cell.getAttribute(SIZE_COLUMN_ATTRIBUTE) ?? ''
    widest[key] = Math.max(widest[key] ?? 0, found[index] ?? 0)
  })
  for (const [key, width] of Object.entries(widest)) {
    if (width > 0) { widths[key] = Math.ceil(width + padding) }
  }
  return widths
}

interface Options {
  /** Grow only: a table whose rows mount and unmount as it scrolls (virtual) never takes a column narrower. */
  growOnly: boolean
  /** The columns to size. */
  keys: string[]
  /** The cell's inline padding on both sides, px. */
  padding: number
  /** The viewer's language: the texts are in it, so a new one measures again. */
  locale: string
  /** The rows shown. A new data set (a filter, a sort, a page) measures again: told by the count and the first and last row. */
  rows: Array<Array<{ stringValue?: string; valueKey: string }>>
  table: React.RefObject<HTMLElement | null>
}

/**
 * The measured widths of the columns that ask for `sizeToContent`: after the keys resolve (the cells are already in the viewer's
 * language), again whenever the mounted rows change, and from scratch when `resetKey` changes. Nothing else is rendered or
 * mutated: the widths are state, handed to the layout as a column's own width.
 */
export const useContentWidths = ({ growOnly, keys, locale, padding, rows, table }: Options): ContentWidths => {
  const signature = (row: Options['rows'][number] | undefined) => keys.map((key) => row?.find((cell) => cell.valueKey === key)?.stringValue ?? '').join('\u0001')
  const resetKey = [locale, keys.join(','), rows.length, signature(rows[0]), signature(rows[rows.length - 1])].join('\u0002')
  const [state, setState] = useState<{ resetKey: string; widths: ContentWidths }>({ resetKey, widths: {} })
  const wanted = keys.join('\u0000')

  const measure = () => {
    const next = measureContentWidths(table.current, keys, padding)
    setState((current) => {
      const fresh = current.resetKey !== resetKey
      const base = fresh ? {} : current.widths
      const merged: ContentWidths = {}
      let changed = fresh
      for (const key of keys) {
        const found = next[key]
        const before = base[key]
        const value = valueOf(before, found, growOnly)
        if (value !== undefined) { merged[key] = value }
        if (value !== before) { changed = true }
      }
      return changed ? { resetKey, widths: merged } : current
    })
  }

  // After every render: the cells are in the DOM with their text in the viewer's language.
  useLayoutEffect(() => {
    if (keys.length) { measure() }
  })

  // Rows mounting and unmounting as a virtual table scrolls change nothing React renders, so they are watched on the DOM.
  useEffect(() => {
    const element = table.current
    if (!element || !keys.length || typeof MutationObserver === 'undefined') { return undefined }
    let frame = 0
    let cancelled = false
    // The fonts arriving change every text's width without changing the DOM: measure again once they are in.
    void document.fonts?.ready.then(() => {
      if (!cancelled) { measure() }
    })
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(element, { childList: true, subtree: true })
    return () => {
      cancelled = true
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [wanted, resetKey, growOnly, padding])

  return state.resetKey === resetKey ? state.widths : {}
}
