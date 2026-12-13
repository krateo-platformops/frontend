/**
 * A set of nodes with NO edges, wrapped into rows. A graph without dependencies has no order and no
 * rank: the layered layout (dagre) puts all of it in rank 0, which is ONE row however many nodes there
 * are, and a row of six cards is wider than a narrow column. The trace page's services card is ~390px,
 * and its six services stood side by side in 1,190px, cut at the right edge with the rest a scroll away.
 * Nothing about the nodes asks for a row, so they wrap: as many columns as the box holds, in the order
 * they came.
 *
 * Pure (no G6, no DOM). The positions go to G6 through the registered `baseline` layout, which only
 * puts each node at a centre it is given.
 */
import type { GraphSpacing } from './graphConfig'

export interface WrappedGeometry {
  /** The card's box, [width, height]. */
  nodeSize: [number, number]
  /** `nodesep` between cards, across and down: there are no ranks, so no rank gap. */
  spacing: GraphSpacing
}

/** How many cards of `cardWidth`, `gap` apart, fit across `room` px: at least one. */
export const wrappedColumns = (room: number, cardWidth: number, gap: number): number =>
  Math.max(1, Math.floor((room + gap) / (cardWidth + gap)))

/** The rows `count` cards take in `columns` columns. */
export const wrappedRows = (count: number, columns: number): number => Math.ceil(count / Math.max(1, columns))

/**
 * The drawn [width, height] of `count` cards in `columns` columns. A short last row does not narrow
 * it, and one row of fewer cards than columns is as wide as those cards.
 */
export const wrappedSize = (count: number, columns: number, { nodeSize: [width, height], spacing }: WrappedGeometry): [number, number] => {
  if (count === 0) { return [0, 0] }
  const across = Math.min(count, Math.max(1, columns))
  const rows = wrappedRows(count, columns)
  return [across * width + (across - 1) * spacing.nodesep, rows * height + (rows - 1) * spacing.nodesep]
}

/** Each card's centre, in reading order, the first card's centre at [0, 0]. */
export const wrappedPositions = (
  ids: readonly string[],
  columns: number,
  { nodeSize: [width, height], spacing }: WrappedGeometry,
): Record<string, [number, number]> => {
  const across = Math.max(1, columns)
  const positions: Record<string, [number, number]> = {}
  ids.forEach((id, index) => {
    positions[id] = [(index % across) * (width + spacing.nodesep), Math.floor(index / across) * (height + spacing.nodesep)]
  })
  return positions
}
