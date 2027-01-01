import type { Table as WidgetType } from './Table.type'
import { EMPTY_CELL, isBlank, NUMERIC_RE } from './tableSorting'

type WidgetData = WidgetType['spec']['widgetData']
type Column = WidgetData['columns'][number]
type Row = NonNullable<WidgetData['dataSource']>[number]
type Cell = Row[number]

/**
 * Advance width of one tag glyph, in em of the tag's font size. Tags render in JetBrains Mono
 * (index.css), and every monospace fallback in that stack is 0.6em too.
 */
export const TAG_GLYPH_EM = 0.6

/**
 * Advance width of one digit in a table cell, in em of the cell's font size. Cells render tabular
 * figures (index.css); Inter's are about 0.62em, so 0.65 errs wide: a number column a few px roomy
 * is fine, a number cut is not.
 */
export const NUM_GLYPH_EM = 0.65

/** Average advance of a text glyph in a cell, in em. Only weighs how the text columns share space. */
export const TEXT_GLYPH_EM = 0.55

/** The letter-spacing of a header, in em of its font size (Table.module.css `.headerWrap`). */
export const HEADER_SPACING_EM = 0.08

/**
 * Width (px) of one header glyph with the space after it: JetBrains Mono (TAG_GLYPH_EM) and the design's
 * letter-spacing. The glyph is rounded up to a whole pixel, because a browser that places text on whole
 * pixels draws it that wide: at 11px that is 7px a letter, not 6.6, and a header of one long word lost its
 * last letter under the sort arrows. Where text is placed on fractions the column is a few px roomy.
 */
export const headerGlyphWidth = (fontSize: number): number => Math.ceil(fontSize * TAG_GLYPH_EM) + fontSize * HEADER_SPACING_EM

/** The antd Table and Tag tokens column widths are built from. */
export type ColumnTokens = {
  /** antd Table cell inline padding, both sides, for the table's size (border included). */
  cellPadding: number
  /** antd Table cell font size (`fontSize`). */
  cellFontSize: number
  /** antd Tag font size (`fontSizeSM`). */
  fontSize: number
  /** Header font size, px (`--krateo-text-label-sm`). */
  headerFontSize: number
  /** antd sorter icon plus its inline-start margin, px. */
  sorterWidth: number
  /** antd Tag inline padding plus its border, both sides. */
  tagChrome: number
}

/** A column's declared width in px; a CSS-length string cannot be summed, so it reads as undeclared. */
const pxWidth = (column: Column): number | undefined => (typeof column.width === 'number' ? column.width : undefined)

const cellOf = (row: Row, valueKey: string): Cell | undefined => row.find((candidate) => candidate.valueKey === valueKey)

/** The text a jsonSchemaType cell renders, the same way Table renders it. */
const cellText = (cell: Cell | undefined): string | undefined => {
  if (cell?.kind !== 'jsonSchemaType') { return cell?.stringValue }
  switch (cell.type) {
    case 'integer':
    case 'number':
      return cell.numberValue === undefined ? undefined : String(cell.numberValue)
    case 'decimal':
      return cell.decimalValue === undefined ? undefined : String(cell.decimalValue)
    case 'string':
      return cell.stringValue
    default:
      return undefined
  }
}

/** The `secondaryVariant`s drawn under the value (tableSecondary.tsx); the others stand beside it, on its line. */
const WORDS_UNDER: ReadonlySet<string> = new Set(['line', 'note'])

/**
 * Whether a column is numeric, decided by its cells' kind: every cell is a jsonSchemaType integer,
 * number or decimal (with a value or without), or a string holding a plain number. Empty and placeholder cells ("-", "null")
 * do not count either way, and a column needs at least one number. A `tag` cell is a status or a note
 * ("Measured, not billed") standing in for a number, so it counts like a blank: it neither proves nor
 * disproves the column numeric (a column of only tags has no number, so it is not numeric). Every other
 * kind still makes the column non-numeric, and so does a second line of words under a number (`secondaryText`,
 * who set it): right-aligned, those words ran into the column beside them. A mark BESIDE the number ("changed")
 * changes nothing, or the column would jump the moment one value gets it. Numeric columns right-align and size to their content.
 */
export const isNumericColumn = (rows: Row[], valueKey: string): boolean => {
  let sawNumber = false
  for (const row of rows) {
    const cell = cellOf(row, valueKey)
    if (!cell || cell.kind === 'tag') { continue }
    if (cell.kind !== 'jsonSchemaType') { return false }
    if (cell.secondaryText && WORDS_UNDER.has(cell.secondaryVariant ?? 'line')) { return false }
    if (cell.type === 'integer' || cell.type === 'number' || cell.type === 'decimal') {
      // A cell TYPED as a number is a number's place even with no value yet: a column of them, all
      // missing, still right-aligns its dashes (UX audit #48), as it does when one has a value.
      sawNumber = true
      continue
    }
    if (cell.type !== 'string') { return false }
    if (isBlank(cell.stringValue)) { continue }
    if (!NUMERIC_RE.test((cell.stringValue ?? '').trim())) { return false }
    sawNumber = true
  }
  return sawNumber
}

/**
 * The characters on the longest line of a title wrapped at word boundaries onto at most two lines,
 * as narrow as that allows: "CPU request (m)" → 11 ("CPU request" / "(m)").
 */
export const headerLineChars = (title: string): number => {
  const words = title.trim().split(/\s+/).filter(Boolean)
  if (!words.length) { return 0 }
  const lines = (width: number): number => {
    let count = 1
    let line = 0
    for (const word of words) {
      if (line && line + 1 + word.length > width) {
        count += 1
        line = word.length
      } else {
        line = line ? line + 1 + word.length : word.length
      }
    }
    return count
  }
  let width = Math.max(...words.map((word) => word.length))
  while (lines(width) > 2) { width += 1 }
  return width
}

/** The width (px) a column needs for its header to read in full on at most two lines, sorter included. */
export const headerWidth = (column: Column, tokens: ColumnTokens): number => (
  Math.ceil(headerLineChars(column.title) * headerGlyphWidth(tokens.headerFontSize) + tokens.sorterWidth + tokens.cellPadding)
)

/** Longest rendered value of a column, in characters, over the cells `accept` keeps. */
const longestValue = (rows: Row[], valueKey: string, accept: (cell: Cell) => boolean): number => rows.reduce((longest, row) => {
  const cell = cellOf(row, valueKey)
  if (!cell || !accept(cell)) { return longest }
  return Math.max(longest, (cell.kind === 'tag' ? cell.stringValue ?? EMPTY_CELL : cellText(cell) ?? EMPTY_CELL).length)
}, 0)

/**
 * The width (px) a tag column needs so its widest tag shows in full, or undefined when the column
 * renders no tags. Never below the author's own width/minWidth. A tag column whose author set a
 * CSS-length `width` keeps that width verbatim: the author has sized it.
 */
export const tagColumnWidth = (column: Column, rows: Row[], tokens: ColumnTokens): number | undefined => {
  const chars = longestValue(rows, column.valueKey, (cell) => cell.kind === 'tag')
  if (!chars || typeof column.width === 'string') { return undefined }
  const fit = Math.ceil(chars * tokens.fontSize * TAG_GLYPH_EM + tokens.tagChrome + tokens.cellPadding)
  return Math.max(fit, headerWidth(column, tokens), pxWidth(column) ?? 0, column.minWidth ?? 0)
}

/**
 * The width (px) a numeric column needs: its widest value or its two-line header, whichever is wider.
 * Undefined for a non-numeric column, or one whose author set a CSS-length `width`.
 */
export const numericColumnWidth = (column: Column, rows: Row[], tokens: ColumnTokens): number | undefined => {
  if (typeof column.width === 'string' || !isNumericColumn(rows, column.valueKey)) { return undefined }
  // The numbers only: a tag in the column is measured as a tag (tagColumnWidth), which columnLayout takes the wider of.
  const chars = longestValue(rows, column.valueKey, (cell) => cell.kind !== 'tag')
  const fit = Math.ceil(chars * tokens.cellFontSize * NUM_GLYPH_EM + tokens.cellPadding)
  return Math.max(fit, headerWidth(column, tokens), pxWidth(column) ?? 0, column.minWidth ?? 0)
}

/**
 * The measure a sentence wraps at inside a cell, in characters: Table.module.css `.sentence` caps the
 * cell's text at this many `ch`. Text longer than this with a space in it is a sentence; a name, a
 * path or an id (no space) keeps its one line.
 */
export const SENTENCE_CHARS = 60

/** Whether a cell's text is a sentence that wraps at SENTENCE_CHARS rather than widening its column. */
export const isSentence = (text: string): boolean => text.length > SENTENCE_CHARS && /\s/.test(text.trim())

/**
 * How far below their header floors a fitContent table's text columns are squeezed rather than the
 * table scroll sideways: 24px, or a tenth of the floors when that is more. A fitContent table whose
 * floors overran its container by a few px drew a full-width scrollbar under the table for those few
 * px (UX audit TBL-1: /agents' token tables, 470px of room for 478px of floors). Within this slack
 * the text columns share the room as a virtual table's do, their headers ellipsized with the full
 * title on hover; past it the table really does not fit, and scrolls.
 */
export const squeezeSlack = (floorSum: number): number => Math.max(24, Math.round(floorSum / 10))

export type ColumnLayout = {
  /** Whether each column is numeric (right-aligned). */
  numeric: boolean[]
  /** Fixed width per column index, undefined where antd sizes it. A virtual table sizes every column. */
  widths: (number | undefined)[]
  /**
   * The table's numeric scroll.x, undefined when nothing is sized. A fitContent table's is its floor
   * (every column at its least); a virtual table's is exactly the sum of `widths`.
   */
  scrollX?: number
}

/**
 * Column widths for a table whose cells truncate (fitContent or virtual). Mirrors antd: fixed column
 * widths, and a numeric scroll.x for a fitContent table so it fills its container when there is room
 * and scrolls horizontally when there is not.
 *
 * - A tag column fits its widest tag and a numeric column its widest value, each at least wide
 *   enough for its header on two lines.
 * - The text columns share what is left (`containerWidth`, once measured): each gets its header's
 *   two-line width, and the rest is split in proportion to how much more its content asks for.
 * - A virtual table cannot scroll sideways in view (its scrollbar is hidden at rest, at the foot of
 *   the viewport), so when the text columns' headers do not fit it squeezes them proportionally and
 *   their headers ellipsize, full title on hover. A fitContent table does the same within
 *   `squeezeSlack` of fitting, and past it keeps their floors and scrolls.
 *
 * A VIRTUAL table gets a width for EVERY column, and a scroll.x that is their sum. antd draws it as
 * two pieces lined up only by those widths: a fixed-layout header table, and a virtual list whose
 * cells are positioned from each column's width. A column antd sizes itself, or a scroll.x that is
 * not the sum (antd reads a non-numeric one as 1), lets the two disagree, and the body drifts under
 * the header. So a virtual table's text columns are sized even with no tag or numeric column beside
 * them, and sit at their floors until the container is measured; a column whose author width is a
 * CSS length, which a sum cannot hold, shares the room as a text column.
 *
 * Before the container is measured a fitContent table's text columns are left to antd (an equal
 * share). A fitContent table with no tag or numeric column AND no column of an author px width is
 * left exactly as it was.
 *
 * A column with a px width is a fixed column too, and so is the `rowActions` column Table injects
 * (its measured width): left to antd, a fitContent table whose fixed columns filled its container
 * (a text-only table with a 200px column and two buttons at 400px) drew every text column at 0px,
 * with no scroll.x to reach them. Such a table takes the squeeze-or-scroll path below.
 */
export const columnLayout = (
  columns: Column[],
  rows: Row[],
  tokens: ColumnTokens,
  { containerWidth = 0, virtual = false }: { containerWidth?: number; virtual?: boolean } = {},
): ColumnLayout => {
  const numeric = columns.map((column) => isNumericColumn(rows, column.valueKey))
  // A numeric column holding a tag row needs both: the widest number and the widest tag, so neither is cut.
  const sized = columns.map((column, index) => {
    const tagWidth = tagColumnWidth(column, rows, tokens)
    const numberWidth = numeric[index] ? numericColumnWidth(column, rows, tokens) : undefined
    return tagWidth !== undefined && numberWidth !== undefined ? Math.max(tagWidth, numberWidth) : tagWidth ?? numberWidth
  })
  // A table with no sized column at all (no tag, numeric or px-width column) is antd's own until it must scroll.
  const unsized = !virtual && sized.every((width) => width === undefined) && columns.every((column) => pxWidth(column) === undefined)

  // The author's px width counts as fixed; every other unsized column is a text column.
  const fixed = sized.map((width, index) => width ?? pxWidth(columns[index]))
  const text = columns.map((_, index) => index).filter((index) => fixed[index] === undefined && (virtual || typeof columns[index].width !== 'string'))
  const floors = new Map(text.map((index) => [index, Math.max(headerWidth(columns[index], tokens), columns[index].minWidth ?? 0)]))
  const floorSum = [...floors.values()].reduce((sum, floor) => sum + floor, 0)
  const fixedSum = fixed.reduce<number>((sum, width) => sum + (width ?? 0), 0)
  const scrollX = fixedSum + floorSum
  // Every column of a virtual table has a width (the author's px width where nothing else sized it),
  // and its scroll.x is exactly their sum.
  const virtualLayout = (widths: (number | undefined)[]): ColumnLayout => {
    const every = fixed.map((width, index) => width ?? widths[index] ?? floors.get(index) ?? 0)
    return { numeric, scrollX: every.reduce((sum, width) => sum + width, 0), widths: every }
  }

  const room = containerWidth - fixedSum
  const scrolls = room < floorSum && floorSum - room > squeezeSlack(floorSum)
  // Left to antd, a fitContent table of nothing but text columns shares its container equally, however
  // narrow: nine columns in a phone's 296px were 33px each, every header cut to two letters (UX audit
  // #1). Once the headers' floors do not fit, the table keeps them and scrolls, as a sized table does.
  if (unsized && (containerWidth <= 0 || !scrolls)) { return { numeric, widths: sized } }
  if (unsized && scrolls) {
    // antd's auto layout gives every unsized column an equal share of scroll.x (its cells, if any, decide
    // the rest): an empty table's nine headers each got 70px, and "Username" (88 with its sorter) was cut.
    // Each text column is given its own floor, so a header always fits its label and sort icon.
    return { numeric, scrollX, widths: columns.map((_, index) => floors.get(index)) }
  }
  if (containerWidth <= 0 || !text.length || (scrolls && !virtual)) {
    // A virtual table not measured yet, or with nothing to share, takes each text column at its floor.
    return virtual ? virtualLayout([]) : { numeric, scrollX, widths: sized }
  }

  const widths = [...sized]
  if (room < floorSum) {
    // Squeezed (a virtual table, or a fitContent one within squeezeSlack of fitting): every text
    // column keeps the same share of its floor, and the last one the rounding, so together they fill
    // the room exactly. Never below a column's padding.
    let left = room
    text.forEach((index, position) => {
      const share = position === text.length - 1 ? left : Math.floor((floors.get(index) ?? 0) * room / floorSum)
      widths[index] = Math.max(tokens.cellPadding, share)
      left -= share
    })
    return virtual ? virtualLayout(widths) : { numeric, scrollX: fixedSum + room, widths }
  }
  const wants = new Map(text.map((index) => {
    const content = Math.ceil(longestValue(rows, columns[index].valueKey, () => true) * tokens.cellFontSize * TEXT_GLYPH_EM + tokens.cellPadding)
    return [index, Math.max(content - (floors.get(index) ?? 0), 0)]
  }))
  const wantSum = [...wants.values()].reduce((sum, want) => sum + want, 0)
  const extra = room - floorSum
  let left = room
  text.forEach((index, position) => {
    const share = wantSum ? (wants.get(index) ?? 0) / wantSum : 1 / text.length
    const width = position === text.length - 1 ? left : Math.floor((floors.get(index) ?? 0) + extra * share)
    widths[index] = width
    left -= width
  })
  return virtual ? virtualLayout(widths) : { numeric, scrollX, widths }
}

/**
 * Advance width of one Button-label glyph, in em of the button's font size, for where the label cannot be measured (a test, a browser
 * without OffscreenCanvas). Labels render in Inter (about 0.5em on average, 0.45em to 0.6em by the letters); 0.6 errs wide, because a cut
 * verb is worse than a roomy cell. Where the label can be measured, `labelWidth` replaces the guess.
 */
export const BUTTON_GLYPH_EM = 0.6

/** The antd Button and Space tokens the `rowActions` column is sized from. */
export type RowActionsTokens = {
  /** antd Table cell inline padding, both sides, for the table's size (border included). */
  cellPadding: number
  /** antd Button font size (`fontSize`). */
  buttonFontSize: number
  /** A small antd Button's inline padding plus its border, both sides. */
  buttonChrome: number
  /** A Button's icon (`fontSize`) plus the gap before its label (`marginXS`). */
  iconWidth: number
  /** antd Space `small` gap (`paddingXS`). */
  spaceGap: number
  /** The kebab: a small icon-only antd Button is square, `controlHeightSM` wide. */
  kebabWidth: number
  /** The width (px) of a button's label as the browser draws it, in the button's font (buttonLabelWidth.ts). Unset: the glyph estimate. */
  labelWidth?: (label: string) => number
}

/**
 * The width (px) the `rowActions` column needs (#700): the kebab, or every button in a row with the
 * Space gaps between them. Only a TRUNCATING table takes it (Table.tsx): its layout is fixed, the
 * text columns share exactly the container less every sized column, and an unsized actions column
 * would get what is left of that, which is nothing. A max-content table sizes the column to its
 * buttons already.
 */
export const rowActionsColumnWidth = (
  rowActions: readonly { icon?: string; inline?: boolean; label: string }[],
  display: 'menu' | 'buttons' | undefined,
  tokens: RowActionsTokens,
): number => {
  const widthOf = (actions: readonly { icon?: string; label: string }[]) => actions.reduce((sum, rowAction) => (
    sum + Math.ceil(tokens.labelWidth ? tokens.labelWidth(rowAction.label) : rowAction.label.length * tokens.buttonFontSize * BUTTON_GLYPH_EM) + tokens.buttonChrome + (rowAction.icon ? tokens.iconWidth : 0)
  ), 0)
  if (display !== 'buttons') {
    // The `inline` links beside the kebab (the menu display only); the kebab is there while an action stays in it.
    const inline = rowActions.filter((rowAction) => rowAction.inline)
    if (!inline.length) { return tokens.kebabWidth + tokens.cellPadding }
    const kebab = inline.length < rowActions.length ? tokens.kebabWidth + tokens.spaceGap : 0
    return widthOf(inline) + (inline.length - 1) * tokens.spaceGap + kebab + tokens.cellPadding
  }
  return widthOf(rowActions) + (rowActions.length - 1) * tokens.spaceGap + tokens.cellPadding
}
