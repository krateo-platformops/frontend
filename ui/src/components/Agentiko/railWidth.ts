/**
 * The rail's width geometry: the persisted user-resizable base width, the fixed extra the
 * history split adds, and the responsive clamps that keep a wide persisted width from
 * crushing `main` on a narrow viewport.
 *
 * Split out of AgentikoRail.tsx so the arithmetic is readable (and testable) apart from
 * the component that drags it. Mirrors the max-width backstop in AgentikoRail.module.css.
 */

import { RAIL_WIDTH_STORAGE_KEY } from './storageKeys'

// User-resizable base width (the docked width before the history split's fixed +256px extra —
// see HISTORY_EXTRA_WIDTH below — or the full-width override). Persisted across sessions the same
// way ThemeModeContext persists its mode: read once at mount, written on drag-end only (not on
// every pointermove, to avoid hammering localStorage mid-drag).
//
// The KEY itself lives in `storageKeys.ts` and is re-exported here (AgentikoRail.tsx imports it
// from this module to write on drag-end). It moved there so that naming it is impossible before
// the autopilot→agentiko key migration has run — see that file's header.
export { RAIL_WIDTH_STORAGE_KEY }
export const RAIL_MIN_WIDTH = 320
export const RAIL_MAX_WIDTH = 720
const RAIL_DEFAULT_WIDTH = 384
// Kept equal to 640 - 384, the pre-resize .apRail.open.split delta, so a never-resized rail is
// byte-identical to the old fixed-width behavior.
export const HISTORY_EXTRA_WIDTH = 256

/**
 * Whether the history list and the conversation have room side by side, judged by the panel's own width and not the window's: the
 * panel as docked (or the whole width, on a phone or full width) minus the list's extra leaves less than the narrowest panel. Then the
 * open history takes the whole panel and the conversation is out of sight until it is closed, so neither is squeezed.
 */
export const historyStacks = (panelWidth: number): boolean => panelWidth - HISTORY_EXTRA_WIDTH < RAIL_MIN_WIDTH

export const clampRailWidth = (value: number) => Math.min(RAIL_MAX_WIDTH, Math.max(RAIL_MIN_WIDTH, value))

// Responsive guard: on a narrow viewport, a persisted-wide `railWidth` (dragged on a bigger
// screen) or the history split's fixed +256 must not crush `main` to nothing. Mirrors the
// max-width backstop in AgentikoRail.module.css (which wins regardless, even before this
// runs) but also keeps the drag itself from fighting that CSS clamp mid-gesture — without it,
// the handle would visually detach from the cursor once the box hit its CSS max-width while
// `railWidth` kept climbing underneath. ABSOLUTE_MIN_DOCK is the floor even on a tiny viewport,
// matching the CSS backstop's own floor (never squeeze the rail into something unusable).
const ABSOLUTE_MIN_DOCK = 240
const NARROW_VIEWPORT = 640
export const maxDockableWidth = (viewportWidth: number) => Math.max(ABSOLUTE_MIN_DOCK, viewportWidth - (viewportWidth <= NARROW_VIEWPORT ? 64 : 200))

export const getStoredRailWidth = (): number => {
  const stored = Number(localStorage.getItem(RAIL_WIDTH_STORAGE_KEY))
  return Number.isFinite(stored) && stored > 0 ? clampRailWidth(stored) : RAIL_DEFAULT_WIDTH
}

/** One arrow press moves the rail's left edge by this much (Shift: the larger step). The rail sits at the right, so Left widens it and Right narrows it. */
export const RAIL_KEY_STEP = 24
export const RAIL_KEY_STEP_LARGE = 96

/**
 * The width a key on the resize handle asks for, or null when the key is not one of its keys. The same clamps as the drag:
 * the persisted-width range, and the viewport's room once the history split's extra is taken out. Home and End go to the ends.
 */
export const widthAfterKey = (current: number, key: string, shift: boolean, extra: number, viewportWidth: number): number | null => {
  const step = shift ? RAIL_KEY_STEP_LARGE : RAIL_KEY_STEP
  const room = Math.max(200, maxDockableWidth(viewportWidth) - extra)
  const asked: Record<string, number> = { ArrowLeft: current + step, ArrowRight: current - step, End: RAIL_MAX_WIDTH, Home: RAIL_MIN_WIDTH }
  const next = Object.hasOwn(asked, key) ? asked[key] : null
  return next === null ? null : Math.min(clampRailWidth(next), room)
}
