// Imports nothing: the error pages use it, and they must not reach the widget renderer through the action hooks.
/**
 * Write `text` to the clipboard. The async API needs a secure context (https or localhost); a portal served
 * over plain http (an internal load balancer) has none, so it falls back to selecting a hidden field and
 * `execCommand('copy')`. Resolves false when neither worked.
 */
export const writeClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)

      return true
    } catch {
      // Permission refused or the document is not focused: try the older way.
    }
  }
  if (typeof document === 'undefined') { return false }
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.style.position = 'fixed'
  field.style.opacity = '0'
  document.body.append(field)
  field.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
  }
}
