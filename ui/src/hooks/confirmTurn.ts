/**
 * Whose turn it is to open a confirm dialog.
 *
 * A control opens one dialog at a time: while its dialog is open, a further confirm of it is refused (a second click is not a second
 * question). The verification a write set asks for part-way is not a click: part of the set is written, so it waits until no confirm
 * dialog is open anywhere in the portal, and then opens. Several that wait open one after the other, in the order they asked.
 */
let openDialogs = 0
const waiting: (() => void)[] = []

const openNext = (): void => {
  if (openDialogs === 0) { waiting.shift()?.() }
}

export const takeConfirmTurn = ({ guard, open, refuse, waits }: {
  /** The control's own "a dialog of mine is open". */
  guard: { current: boolean }
  /** Opens the dialog; it calls `settled` once the dialog is over, however it ended. */
  open: (settled: () => void) => void
  /** The answer without a dialog: no. */
  refuse: () => void
  /** Part of what is confirmed is already written: wait for the turn instead of being refused. */
  waits: boolean
}): void => {
  const take = (): void => {
    guard.current = true
    openDialogs += 1
    let over = false
    const settled = (): void => {
      if (over) { return }
      over = true
      guard.current = false
      openDialogs -= 1
      openNext()
    }
    try {
      open(settled)
    } catch (error) {
      console.error('[confirm] the dialog could not be opened:', error)
      refuse()
      settled()
    }
  }
  if (waits) {
    waiting.push(take)
    openNext()
  } else if (guard.current) {
    refuse()
  } else {
    take()
  }
}
