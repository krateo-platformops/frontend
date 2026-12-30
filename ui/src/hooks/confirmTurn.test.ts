/** Whose turn it is to open a confirm dialog: one at a time, a second click refused, the verification of a part-written set waiting. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { takeConfirmTurn } from './confirmTurn'

const opened: string[] = []
const close: Record<string, () => void> = {}
const ask = (name: string, { guard = { current: false }, waits = false }: { guard?: { current: boolean }; waits?: boolean } = {}) => {
  const refuse = vi.fn()
  takeConfirmTurn({
    guard,
    open: (settled) => {
      opened.push(name)
      close[name] = settled
    },
    refuse,
    waits,
  })
  return refuse
}

describe('takeConfirmTurn', () => {
  beforeEach(() => { opened.length = 0 })
  afterEach(() => {
    // The turn is one for the whole portal: that of one test ends with it.
    for (let i = 0; i < opened.length; i++) { close[opened[i]]() }
  })

  it('a second click while the dialog of the same control is open is refused', () => {
    const guard = { current: false }
    ask('first', { guard })
    const refused = ask('second', { guard })
    expect(refused).toHaveBeenCalledTimes(1)
    expect(opened).toEqual(['first'])
    close.first()
    ask('third', { guard })
    expect(opened).toEqual(['first', 'third'])
  })

  it('a verification part-way waits until the open dialog is over, of the same control or of another', () => {
    const guard = { current: false }
    ask('first', { guard })
    ask('other')
    const refused = ask('verify', { guard, waits: true })
    close.first()
    expect(opened).toEqual(['first', 'other'])
    close.other()
    expect(opened).toEqual(['first', 'other', 'verify'])
    expect(refused).not.toHaveBeenCalled()
  })

  it('opens at once when no dialog is open', () => {
    ask('verify', { waits: true })
    expect(opened).toEqual(['verify'])
  })

  it('two that wait open one after the other, in the order they asked', () => {
    ask('first')
    ask('one', { waits: true })
    ask('two', { waits: true })
    close.first()
    expect(opened).toEqual(['first', 'one'])
    // A dialog that says twice that it is over gives the turn once.
    close.first()
    expect(opened).toEqual(['first', 'one'])
    close.one()
    expect(opened).toEqual(['first', 'one', 'two'])
  })

  it('a dialog that cannot be opened is a no, and gives the turn on', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const refuse = vi.fn()
    takeConfirmTurn({ guard: { current: false }, open: () => { throw new Error('no dialog') }, refuse, waits: false })
    expect(refuse).toHaveBeenCalledTimes(1)
    ask('next', { waits: true })
    expect(opened).toEqual(['next'])
    vi.restoreAllMocks()
  })
})
