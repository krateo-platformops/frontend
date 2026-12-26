import { useCallback, useEffect, useRef, type KeyboardEvent } from 'react'

/**
 * The keyboard half of a menu opened from a button, one for every menu of the portal (a row's "…" and the page header's "…"):
 * ArrowDown on the closed button opens it; an open menu has the focus on its first entry, however it was opened (Enter and Space on the button
 * are clicks); Escape and Tab close it and the focus is on the button (Tab then goes on from the button); and `giveBack` puts the focus on the button, which an entry that was chosen calls before its action
 * runs, so a confirmation that is cancelled returns to the button and not to the page.
 * antd's own menu moves between entries (ArrowUp, ArrowDown, Home, End); the header's panel does it with `moveOverEntries`.
 */
export const useMenuKeyboard = (open: boolean, setOpen: (next: boolean) => void) => {
  const trigger = useRef<HTMLButtonElement | HTMLAnchorElement>(null)

  const giveBack = useCallback(() => { trigger.current?.focus() }, [])

  useEffect(() => {
    if (!open) { return undefined }
    // In the capture phase, before the menu's own handlers: antd's dropdown would send the first Tab into its panel.
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') { return }
      event.stopImmediatePropagation()
      giveBack()
      setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => { window.removeEventListener('keydown', onKeyDown, true) }
  }, [open, giveBack, setOpen])

  const onTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' || open) { return }
    event.preventDefault()
    event.stopPropagation()
    setOpen(true)
  }
  return { giveBack, onTriggerKeyDown, trigger }
}

/** The entries of a panel that take the focus: a button that can be used, and a locked entry (`data-menu-locked`), which is reached and does nothing. */
export const menuEntries = (panel: HTMLElement): HTMLElement[] => (
  // In document order (a selector list is not always answered in it).
  [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), [data-menu-locked]')].sort((left, right) => (left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
)

/** ArrowUp and ArrowDown (wrapping), Home and End over the entries of a panel. */
export const moveOverEntries = (panel: HTMLElement, event: KeyboardEvent): void => {
  const entries = menuEntries(panel)
  if (entries.length === 0) { return }
  const at = entries.findIndex((entry) => entry === document.activeElement || entry.contains(document.activeElement))
  const last = entries.length - 1
  const targets: Record<string, number> = { ArrowDown: at < 0 || at === last ? 0 : at + 1, ArrowUp: at <= 0 ? last : at - 1, End: last, Home: 0 }
  const next = targets[event.key]
  if (next === undefined) { return }
  event.preventDefault()
  entries[next]?.focus()
}

/** The first entry of a panel that has just opened, once it can take the focus (antd shows a popup after a first paint). */
export const focusFirstEntry = (panel: () => HTMLElement | null): (() => void) => {
  let tries = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const attempt = () => {
    const root = panel()
    const first = root ? menuEntries(root)[0] : undefined
    first?.focus()
    tries += 1
    if (document.activeElement !== first && tries < 20) {
      timer = setTimeout(attempt, 30)
    }
  }
  timer = setTimeout(attempt, 0)
  return () => { clearTimeout(timer) }
}
