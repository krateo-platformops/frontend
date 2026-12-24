import type { FormInstance } from 'antd'

import { fieldDomId } from './fieldDomId'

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
  const field = document.getElementById(fieldDomId(formId, name))
  const item = field?.closest('.ant-form-item') ?? field
  // The message under the field is drawn after this runs, so what is checked is the field as it is
  // now; the message is allowed for by centring (block: 'center').
  const seen = !!item && isSeenWhole(item)
  form.scrollToField([...name], { block: 'center', scrollMode: seen ? 'if-needed' : 'always' })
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
