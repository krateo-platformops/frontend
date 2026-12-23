import { describe, expect, it } from 'vitest'

import type { RowAction } from '../../components/RowActions'

import { foldedRowActions } from './tableFoldedActions'

const rename: RowAction = { actionId: 'rename', label: 'Rename' }
const open: RowAction = { actionId: 'open', inline: true, label: 'Open' }
const inlineOf = (actions: RowAction[]) => actions.filter((action) => action.inline).map((action) => action.actionId)

describe('the row actions of a table whose buttons folded into the menu', () => {
  it('keeps the main action beside the kebab and puts the link into the menu when the main one fits', () => {
    expect(inlineOf(foldedRowActions([rename, open], true, () => true))).toEqual(['rename'])
  })

  it('puts every action into the menu when the main one does not fit either, so the name is not cut', () => {
    expect(inlineOf(foldedRowActions([rename, open], true, () => false))).toEqual([])
  })

  it('puts every action into the menu when all of them are links (nothing is left to stay)', () => {
    expect(inlineOf(foldedRowActions([{ ...rename, inline: true }, open], true, () => true))).toEqual([])
  })

  it('leaves actions with no inline one as they are: all in the menu, as before', () => {
    const actions = [rename, { actionId: 'delete', label: 'Delete' }]
    expect(foldedRowActions(actions, true, () => true)).toBe(actions)
  })

  it('leaves the actions as written when the buttons did not fold', () => {
    const actions = [rename, open]
    expect(foldedRowActions(actions, false, () => true)).toBe(actions)
  })

  it('does not ask whether the swapped set fits when it is not needed', () => {
    const calls: number[] = []
    foldedRowActions([rename], true, () => {
      calls.push(1)
      return true
    })
    expect(calls).toEqual([])
  })
})
