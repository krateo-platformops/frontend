import { useEffect } from 'react'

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
  if (tooltip.style.left !== left) { tooltip.style.left = left }
  if (tooltip.style.top !== top) { tooltip.style.top = top }
}

let guard: MutationObserver | undefined

/** Starts, once, the watch over the tooltips G2 puts in `body`. */
const guardTooltips = (): void => {
  if (guard) { return }
  const styles = new MutationObserver((records) => {
    records.forEach(({ target }) => {
      if (target instanceof HTMLElement && target.classList.contains('g2-tooltip')) { keepTooltipInWindow(target) }
    })
  })
  guard = new MutationObserver((records) => {
    records.forEach(({ addedNodes }) => addedNodes.forEach((node) => {
      if (!(node instanceof HTMLElement)) { return }
      // G2 creates, fills and places the tooltip in one go, so the first placement is behind us: fit it now, and watch the next ones.
      styles.observe(node, { attributeFilter: ['style'], attributes: true })
      if (node.classList.contains('g2-tooltip')) { keepTooltipInWindow(node) }
    }))
  })
  guard.observe(document.body, { childList: true })
}

const MOUNT = { mount: 'body' }

/** `tooltip` for the chart's `interaction.tooltip`: spread it with any other option the chart sets. */
export function useChartTooltip(): { tooltip: typeof MOUNT } {
  useEffect(guardTooltips, [])
  return { tooltip: MOUNT }
}
