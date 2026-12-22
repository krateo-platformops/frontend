/**
 * The rail's resize handle, on its left edge: a vertical splitter that a pointer drags and the
 * keyboard moves. It was a mouse-only `aria-hidden` strip; now it is in the tab order as a
 * `separator` whose value is the rail's width, so a keyboard or screen-reader user can resize too.
 *
 *   ←/→       wider / narrower by RESIZE_STEP (the handle is on the LEFT edge, so left widens);
 *   Home/End  the narrowest / widest the viewport allows.
 *
 * Both gestures go through the same clamps (railWidth.ts `fitRailWidth`) and persist the same
 * key: the drag once on release, a key press at once (each press is a finished change).
 *
 * Split out of AgentikoRail.tsx, which is at the repo's code-line cap.
 */
import { type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

import { useTranslation } from '../../i18n'

import styles from './AgentikoRail.module.css'
import { fitRailWidth, HISTORY_EXTRA_WIDTH, RAIL_WIDTH_STORAGE_KEY, railWidthBounds } from './railWidth'

/** How far one arrow press moves the edge, in px. */
export const RESIZE_STEP = 16

const persist = (width: number) => {
  try {
    localStorage.setItem(RAIL_WIDTH_STORAGE_KEY, String(width))
  } catch {
    // Storage unavailable (private mode, quota): the width still applies for this session.
  }
}

export interface RailResizeHandleProps {
  /** The history split is open: the rail is HISTORY_EXTRA_WIDTH wider than its base width. */
  historyOpen: boolean
  railRef: RefObject<HTMLElement | null>
  /** The base width (without the history split's extra). */
  railWidth: number
  setRailWidth: (update: number | ((current: number) => number)) => void
  /** A drag is in progress: the rail suspends its width transition meanwhile. */
  setResizing: (resizing: boolean) => void
  viewportWidth: number
}

export const RailResizeHandle = ({ historyOpen, railRef, railWidth, setRailWidth, setResizing, viewportWidth }: RailResizeHandleProps) => {
  const { t } = useTranslation()
  const extra = historyOpen ? HISTORY_EXTRA_WIDTH : 0
  const { max, min } = railWidthBounds(viewportWidth, extra)
  const value = fitRailWidth(railWidth, viewportWidth, extra)

  // Drag: the handle sits at x=0 inside `.apRail`, so the rail's right edge — captured once at drag
  // start — stays fixed for the drag's duration and `anchorRight - clientX` is the new total width
  // directly; the history split's extra is subtracted back out so `railWidth` always holds just the
  // resizable base.
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const anchorRight = railRef.current?.getBoundingClientRect().right ?? window.innerWidth
    setResizing(true)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    const onMove = (moveEvent: PointerEvent) => {
      setRailWidth(fitRailWidth(anchorRight - moveEvent.clientX - extra, window.innerWidth, extra))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      setResizing(false)
      setRailWidth((current) => {
        persist(current)
        return current
      })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return
    }
    const target = {
      ArrowLeft: value + RESIZE_STEP,
      ArrowRight: value - RESIZE_STEP,
      End: max,
      Home: min,
    }[event.key]
    if (target === undefined) {
      return
    }
    event.preventDefault()
    const next = fitRailWidth(target, viewportWidth, extra)
    setRailWidth(next)
    persist(next)
  }

  return (
    // C8 exception: a focusable `separator` with aria-value* is an ARIA window-splitter widget, operable by arrow keys.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      aria-label={t('app.agentiko.rail.resize')}
      aria-orientation='vertical'
      aria-valuemax={max}
      aria-valuemin={min}
      aria-valuenow={value}
      aria-valuetext={t('app.agentiko.rail.resize-value', { width: value })}
      className={styles.apResizeHandle}
      data-testid='agentiko-resize-handle'
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      role='separator'
      tabIndex={0}
    />
  )
}
