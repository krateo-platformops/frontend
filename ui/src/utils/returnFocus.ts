import { useEffect, useRef } from 'react'

import { focusTitle } from './focus'

/**
 * WHERE THE FOCUS GOES WHEN A LAYER CLOSES (WCAG 2.4.3), for the two hosts that draw what an action opens
 * (widgets/Drawer, widgets/Modal).
 *
 * antd gives the focus back at the end of its own closing. These hosts throw the whole layer away the moment it
 * closes, so a form is never reopened with old values, and with it went antd's memory of who opened it: the focus
 * fell to `<body>`, and the next Tab started at the top of the page. So the opener is remembered here, outside React,
 * where it also survives a remount of the shell.
 */
export interface FocusReturn {
  /** The layer is about to open: what has the focus now gets it back. */
  remember: () => void
  /** The layer is gone: its opener, or the page's title when the opener went with what was done in the layer. */
  giveBack: () => void
}

export const focusReturn = (): FocusReturn => {
  let opener: Element | null = null
  return {
    giveBack: () => {
      const from = opener
      opener = null
      const active = document.activeElement
      // Only a focus that the layer took with it is moved: one that is on the page (the assistant's message box) is the person's.
      // A question on top that is closing at the same moment still holds it, and is not where it should stay.
      if (active && active !== document.body && !active.closest('[role="dialog"]')) { return }
      if (from instanceof HTMLElement && from !== document.body && from.isConnected) {
        from.focus({ preventScroll: true })
        if (document.activeElement === from) { return }
      }
      const page = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main')
      if (page) { focusTitle(page) }
    },
    remember: () => { opener = document.activeElement },
  }
}

/** Gives the focus back each time `open` goes from true to false. */
export const useFocusReturn = (open: boolean, { giveBack }: FocusReturn): void => {
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open) { giveBack() }
    wasOpen.current = open
  }, [giveBack, open])
}
