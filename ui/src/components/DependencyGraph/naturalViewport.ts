/**
 * Drawing a graph at its TRUE size — a caller whose cards are designed at a pixel size (C19) and
 * must stay readable (the T3 type floor).
 *
 * WHY NOT `autoFit: 'view'`. FlowChart's fit scales the graph to FILL its box, with no zoom cap. In
 * the Blueprint Builder's fixed 360px pane that magnified a one-resource chart five times (a 780×360
 * card, a 50px eyebrow) and shrank builder-publish's four columns to 83% — its 10px eyebrows and
 * class pills to 8.3px, under the floor. Cards designed at 156×72 were never drawn at 156×72.
 *
 * WHAT THIS DOES INSTEAD, after every layout and every resize of the box: zoom 1; centre the graph if
 * it fits; if it does not, pin its LEFT (and top) edge inside the box — the machine reads left to
 * right, so the first state stays in view and the rest is a drag away — rather than centring it and
 * cutting both ends off.
 *
 * A CALLER THAT KNOWS ITS TYPE FLOOR may ask for a zoom under 1 (`zoom`): FlowChart's architecture
 * graph may scale down to fit its box, never past the size at which its smallest text stays legible
 * (architectureVariant's `architectureFit`). The zoom is G6's own camera, never a CSS transform on
 * the canvas — G6 hit-tests in its own coordinates, and a transform it did not make would put every
 * pointer event off by the scale. Never above 1: magnifying is what `view` did wrong.
 */
import type { G6 } from '@ant-design/graphs'

/** The margin kept between an overflowing graph and the box's edge, in px. */
export const NATURAL_PADDING = 16

/** The slice of a live G6 graph the placement drives. */
export type NaturalViewportGraph = Pick<G6.Graph, 'fitCenter' | 'getCanvas' | 'getSize' | 'getViewportByCanvas' | 'translateBy' | 'zoomTo'>

/**
 * How far is too far from where the graph should stand to leave it (px): under half a pixel nothing shows. And the step
 * added to a correction, so the camera never has to reach exactly 0 again (below).
 */
const PLACED_WITHIN = 0.5
const OFF_ZERO = 0.01

/**
 * Along one axis, the pan that puts the drawing where it belongs: pinned at `padding` when it overflows the box, else
 * centred. `fitCenter` should already have centred it, but @antv/g-lite 2.7.0 cannot move its camera to exactly 0 on an
 * axis (`createVec3` reads `x[1] || y`, so a 0 keeps the old position): a single row of cards is laid out around y 0, so
 * it stayed centred on the box's top edge, its upper half cut off (#1545). A centred axis that is still off is moved the
 * rest of the way, a hundredth of a pixel short of 0 so the camera takes it.
 */
interface AxisPlace {
  box: number
  /** where fitCenter's own bounds (the whole canvas) stand on this axis, and how long they are */
  centred: { extent: number; start: number }
  extent: number
  padding: number
  start: number
}

const axisOffset = ({ box, centred, extent, padding, start }: AxisPlace): number => {
  if (extent + 2 * padding > box) { return padding - start }
  const off = (box - centred.extent) / 2 - centred.start
  return Math.abs(off) < PLACED_WITHIN ? 0 : off + OFF_ZERO
}

/**
 * Place the drawn graph at `zoom` (1 unless the caller asks for less) in its box. No animation: this
 * follows a layout or a resize, and a glide from where G6 left it would be motion that means nothing.
 * The bounds are in canvas coordinates, which the camera's zoom leaves alone, so the size on screen
 * is theirs times the zoom. Resolves to the drawing's [width, height] on screen, as laid out.
 */
export const placeAtNaturalSize = async (graph: NaturalViewportGraph, padding = NATURAL_PADDING, zoom = 1): Promise<[number, number]> => {
  const scale = zoom > 0 ? Math.min(1, zoom) : 1
  await graph.zoomTo(scale, false)
  await graph.fitCenter(false)
  const bounds = graph.getCanvas().getBounds('elements')
  const [width, height] = graph.getSize()
  const [left, top] = graph.getViewportByCanvas([bounds.min[0], bounds.min[1]])
  // What fitCenter centred: the whole canvas's bounds, not only the elements'.
  const centred = graph.getCanvas().getBounds()
  const [centredLeft, centredTop] = graph.getViewportByCanvas([centred.min[0], centred.min[1]])
  const offset: [number, number] = [
    axisOffset({ box: width, centred: { extent: (centred.max[0] - centred.min[0]) * scale, start: centredLeft }, extent: (bounds.max[0] - bounds.min[0]) * scale, padding, start: left }),
    axisOffset({ box: height, centred: { extent: (centred.max[1] - centred.min[1]) * scale, start: centredTop }, extent: (bounds.max[1] - bounds.min[1]) * scale, padding, start: top }),
  ]
  if (offset[0] || offset[1]) {
    await graph.translateBy(offset, false)
  }
  // The drawing's real extent on screen, from the layout's own result — what a caller sizes a scroll to.
  return [(bounds.max[0] - bounds.min[0]) * scale, (bounds.max[1] - bounds.min[1]) * scale]
}

type Edges = Pick<DOMRect, 'bottom' | 'left' | 'right' | 'top'>

/** Along one axis: how far to move [start, end] to sit inside [min, max] with `padding` spare. */
const shiftInto = (start: number, end: number, min: number, max: number, padding: number): number => {
  if (start < min + padding) {
    return min + padding - start
  }
  if (end > max - padding) {
    return max - padding - end
  }
  return 0
}

/**
 * The pan that brings a focused card fully into its box, with the placement's margin — [0, 0] when
 * it is already in view. A card past the RIGHT edge the browser would scroll to on its own (and the
 * graph takes that scroll back as a pan); one past the LEFT or top edge it cannot reach at all, since
 * nothing scrolls below zero — so focus would land somewhere nobody can see.
 */
export const revealOffset = (card: Edges, box: Edges, padding = NATURAL_PADDING): [number, number] => [
  shiftInto(card.left, card.right, box.left, box.right, padding),
  shiftInto(card.top, card.bottom, box.top, box.bottom, padding),
]
