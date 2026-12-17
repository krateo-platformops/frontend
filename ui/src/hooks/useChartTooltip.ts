import { useEffect } from 'react'

import { LAYER } from '../theme/layers'

/**
 * Where G2 draws a chart's tooltip, and keeping it on the screen.
 *
 * WHY NOT G2's DEFAULT. G2 appends the tooltip to the chart's own container, so anything that clips
 * that container clips the tooltip with it: the page's scroll area (`overflow: hidden scroll`,
 * WidgetPage `.content`) cuts it at the right edge, and a card or a tab pane would cut it the same
 * way. And G2 places it from the size of the tooltip it last measured: the tooltip's first show is
 * placed while it is still empty, and the next placement within 60 ms is skipped (the tooltip's
 * `showDelay`), so a pointer that arrives at a point near the right edge and stops leaves a tooltip
 * placed as if it had no width.
 *
 * WHY NOT G2's `bounding`. It is the box the tooltip is flipped inside, but G2 takes it once, when it creates
 * the tooltip (g2 interaction/tooltip.js:88-90; the `update` at :92 does not pass it), and the component copies it
 * into plain numbers (component core/component.js:11, `deepAssign`), so it cannot follow a scroll or a resize and a
 * getter-built box goes dead. Re-setting it through the public API destroys and re-creates the tooltip
 * (g2 runtime/plot.js:307-331 `updateInteraction`, tooltip.js:115-120 `destroyTooltip`). And it cannot fix the
 * first placement either: the tooltip is placed while empty and the fill's placement is skipped by `showDelay`
 * (component ui/tooltip/index.js:196-200).
 *
 * THE FIX, AT THE MOUNT AND AT THE PLACEMENT. The tooltip is mounted on `document.body`, outside every
 * clipping ancestor (G2 styles it inline, so no widget CSS is lost), and whenever G2 places it (it
 * writes `left` and `top`) it is moved back inside the window if it was put across an edge. Watching
 * the element, not G2's events: the chart's own `tooltip:show` is not delivered to a listener on the
 * plots instance.
 */
const MARGIN = 4

/** Moves a G2 tooltip (a `position: absolute` child of `body`) back inside the window. Writes only a change, so its own write ends the watch's turn. */
export const keepTooltipInWindow = (tooltip: HTMLElement): void => {
  const fit = (position: number, size: number, inner: number) => Math.max(MARGIN, Math.min(position, inner - size - MARGIN))
  const left = `${fit(parseFloat(tooltip.style.left) || 0, tooltip.offsetWidth, window.innerWidth)}px`
  const top = `${fit(parseFloat(tooltip.style.top) || 0, tooltip.offsetHeight, window.innerHeight)}px`
  // Above the page's fixed corner controls and the surfaces a chart can be in (theme/layers TOOLTIP): G2's own z-index is 8.
  const layer = String(LAYER.TOOLTIP)
  if (tooltip.style.zIndex !== layer) { tooltip.style.zIndex = layer }
  if (tooltip.style.left !== left) { tooltip.style.left = left }
  if (tooltip.style.top !== top) { tooltip.style.top = top }
}

let guard: MutationObserver | undefined
let styles: MutationObserver | undefined
let charts = 0

/**
 * Starts the watch over the tooltips G2 puts in `body` for one more chart, and returns what ends it for that chart.
 * The two observers are shared by the charts on the page (one set, not one per chart) and the last chart to go
 * disconnects them, so no observer outlives its chart.
 */
export const guardTooltips = (): (() => void) => {
  charts += 1
  if (!guard) {
    const watched = new MutationObserver((records) => {
      records.forEach(({ target }) => {
        if (target instanceof HTMLElement && target.classList.contains('g2-tooltip')) { keepTooltipInWindow(target) }
      })
    })
    styles = watched
    guard = new MutationObserver((records) => {
      records.forEach(({ addedNodes }) => addedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) { return }
        // G2 creates, fills and places the tooltip in one go, so the first placement is behind us: fit it now, and watch the next ones.
        watched.observe(node, { attributeFilter: ['style'], attributes: true })
        if (node.classList.contains('g2-tooltip')) { keepTooltipInWindow(node) }
      }))
    })
    guard.observe(document.body, { childList: true })
  }
  return () => {
    charts -= 1
    if (charts > 0) { return }
    guard?.disconnect()
    styles?.disconnect()
    guard = undefined
    styles = undefined
  }
}

const MOUNT = { mount: 'body' }

/** `tooltip` for the chart's `interaction.tooltip`: spread it with any other option the chart sets. */
export function useChartTooltip(): { tooltip: typeof MOUNT } {
  useEffect(guardTooltips, [])
  return { tooltip: MOUNT }
}
