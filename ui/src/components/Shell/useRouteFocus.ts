import { useEffect, useRef } from 'react'

import { focusTitle } from '../../utils/focus'

/**
 * FOCUS AFTER A ROUTE CHANGE (WCAG 2.4.3).
 *
 * Opening a page from a row, a card or a breadcrumb removes the link that was pressed, and the browser
 * drops the focus to `<body>`: the next Tab starts at the top of the whole app, and a screen reader says
 * nothing about the page that opened. When that happens the focus goes to the new page's `<h1>`, as soon
 * as it is drawn, whatever it is drawn by (a widget page, a builder, the profile).
 *
 * Only a LOST focus is moved. A sidebar entry, the assistant's message box or a field that the new page
 * focused by itself keeps it, and the first thing the person does (a key, a press) ends the wait: from
 * then on the focus is theirs. The start page's own redirect from `/` is not a page change anyone made.
 */
export const useRouteFocus = (pathname: string): void => {
  const previous = useRef(pathname)
  useEffect(() => {
    const from = previous.current
    previous.current = pathname
    if (from === pathname || from === '/') { return undefined }

    const page = document.querySelector('main') ?? document.body
    const pressed = document.activeElement
    const waiting: { for?: MutationObserver } = {}
    const stop = () => {
      waiting.for?.disconnect()
      window.removeEventListener('keydown', stop, true)
      window.removeEventListener('pointerdown', stop, true)
    }
    const settle = () => {
      const active = document.activeElement
      if (active && active !== document.body) {
        // Still on what was pressed: the old page is not gone yet. On anything else: it was moved on purpose.
        if (active !== pressed) { stop() }
        return
      }
      const title = page.querySelector('h1')
      if (title) {
        stop()
        focusTitle(title)
      }
    }
    waiting.for = new MutationObserver(settle)
    waiting.for.observe(page, { childList: true, subtree: true })
    window.addEventListener('keydown', stop, true)
    window.addEventListener('pointerdown', stop, true)
    settle()
    return stop
  }, [pathname])
}
