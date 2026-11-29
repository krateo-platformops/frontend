import type { Widget } from '../types/Widget'

import { resolveMessageKeys } from './resolveKeys'

/**
 * A widget with its `*Key` siblings resolved, ready to hand to the widget component.
 *
 * Only `status.widgetData` is resolved: it is what the server resolved and what every widget
 * renders. It returns the same widget object when nothing in it carried a key (see resolveMessageKeys).
 * A Status-kind body (`status` a string) has no widgetData and passes through.
 */
export const resolveWidgetKeys = (widget: Widget, source: string): Widget => {
  const { status } = widget
  if (typeof status !== 'object' || status === null) { return widget }
  const widgetData = resolveMessageKeys(status.widgetData, source)
  if (widgetData === status.widgetData) { return widget }
  return { ...widget, status: { ...status, widgetData } }
}
