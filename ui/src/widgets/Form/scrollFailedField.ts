import type { FormInstance } from 'antd'

import { fieldDomId } from './fieldDomId'
import styles from './Form.module.css'

/** What a person does with their own hand: from the first of these the page is theirs, and is never scrolled for them again. */
const PERSON_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/** The form's sticky action bar (the `extra` row of Form.module.css), where it is drawn: the nearest one above the item. */
const barOf = (item: Element): Element[] => {
  for (let ancestor = item.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const bar = ancestor.querySelector(`.${styles.extra}`)
    if (bar) { return [bar] }
  }
  return []
}

/** Ends the watch of the last refused submit (one at a time), if there is one. */
let endWatch: (() => void) | undefined

const clipsContent = (element: Element): boolean => {
  const { overflowY } = getComputedStyle(element)
  return (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'hidden') && element.scrollHeight > element.clientHeight
}

/** Whether the whole of `item` is on screen (inside the window and inside every scrolling ancestor)
 *  and nothing else (the form's sticky action bar) sits on top of it. */
const isSeenWhole = (item: Element): boolean => {
  const box = item.getBoundingClientRect()
  let top = 0
  let bottom = window.innerHeight
  for (let ancestor = item.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
    if (clipsContent(ancestor)) {
      const clip = ancestor.getBoundingClientRect()
      top = Math.max(top, clip.top)
      bottom = Math.min(bottom, clip.bottom)
    }
  }
  if (box.top < top || box.bottom > bottom) { return false }
  // No layout engine (jsdom) has no hit-testing: nothing can be said to cover the field.
  if (typeof document.elementFromPoint !== 'function') { return true }
  const x = box.left + Math.min(box.width / 2, 40)
  // Top, middle and bottom of the item: the action bar covers the bottom of a field, not its top.
  return [box.top + 2, box.top + box.height / 2, box.bottom - 2].every((y) => {
    const hit = document.elementFromPoint(x, y)
    return !!hit && item.contains(hit)
  })
}

/**
 * Brings the first field a refused submit names to the middle of the screen, so its message is seen.
 *
 * antd's `scrollToFirstError` scrolls in `if-needed` mode, and that test is made on the field's INPUT
 * (compute-scroll-into-view: `if ("if-needed" === scrollMode && targetTop >= 0 && ... targetBottom <=
 * viewportHeight ...) return`): it uses the element's own rectangle, ignores `scroll-margin` (which
 * only moves where a scroll lands), and knows nothing of what is drawn on top. A field under the
 * form's sticky action bar, or whose message falls below the fold, is "in view" for it, so a refused
 * submit appeared to do nothing. So the whole field (its Form.Item, message included) is checked, and
 * only when it is not wholly seen is the scroll forced: a field plainly visible (a short form, a
 * drawer) stays where it is.
 */
export const scrollFailedField = (form: Pick<FormInstance, 'scrollToField'>, name: ReadonlyArray<string | number>, formId = ''): void => {
  endWatch?.()
  endWatch = undefined
  const field = document.getElementById(fieldDomId(formId, name))
  const item = field?.closest('.ant-form-item') ?? field
  const scroll = (): void => {
    // What is checked is the field as it is now: the message under it is drawn after this first run, and is allowed for below.
    const seen = !!item && isSeenWhole(item)
    form.scrollToField([...name], { block: 'center', scrollMode: seen ? 'if-needed' : 'always' })
  }
  scroll()
  // The message (and the action bar's summary) arrives after this call and makes the item, and the page, taller. A page that was not
  // tall enough yet could only be scrolled as far as it was, so the field would stop short, under the bar. So the same check is made
  // again at each change of the item's size or of the action bar's, until: the person's own wheel, touch, press or key (the page is theirs from then on: it
  // never moves under their finger), the next refused submit (which watches in its place), or the item leaving the page.
  if (!item || typeof ResizeObserver === 'undefined') { return }
  const growing = new ResizeObserver(() => {
    if (item.isConnected) {
      scroll()
    } else {
      endWatch?.()
    }
  })
  const handOn = (): void => { endWatch?.() }
  growing.observe(item)
  // The action bar is the other thing that changes: its summary ("1 field needs attention") is drawn when the refusal is known, in either order with the message, and it is what covers the field.
  barOf(item).forEach((bar) => { growing.observe(bar) })
  PERSON_MOVES.forEach((move) => { window.addEventListener(move, handOn, { capture: true, passive: true }) })
  endWatch = () => {
    growing.disconnect()
    PERSON_MOVES.forEach((move) => { window.removeEventListener(move, handOn, { capture: true }) })
    endWatch = undefined
  }
}

/**
 * Puts keyboard focus on a field, without moving the page: the caller has just brought it into view
 * (`scrollFailedField`), centred, and a bare `focus()` would scroll it to the nearest edge again.
 */
export const focusFailedField = (name: ReadonlyArray<string | number>, formId = ''): void => {
  document.getElementById(fieldDomId(formId, name))?.focus({ preventScroll: true })
}

/** Brings a failing field into view with its message, and gives it focus. */
export const revealFailedField = (form: Pick<FormInstance, 'scrollToField'>, name: ReadonlyArray<string | number>, formId = ''): void => {
  scrollFailedField(form, name, formId)
  focusFailedField(name, formId)
}
