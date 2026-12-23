import { describe, expect, it } from 'vitest'

import type { RowAction } from '../../components/RowActions'

import { foldedRowActions } from './tableFoldedActions'

const rename: RowAction = { actionId: 'rename', label: 'Rename' }
const open: RowAction = { actionId: 'open', inline: true, label: 'Open' }
const inlineOf = (actions: RowAction[]) => actions.filter((action) => action.inline).map((action) => action.actionId)

describe('the row actions of a table whose buttons folded into the menu', () => {
  it('keeps the main action beside the kebab and puts the link into the menu when the main one fits', () => {
    expect(inlineOf(foldedRowActions([rename, open], () => true))).toEqual(['rename'])
  })

  it('puts every action into the menu when the main one does not fit either, so the name is not cut', () => {
    expect(inlineOf(foldedRowActions([rename, open], () => false))).toEqual([])
  })

  it('puts every action into the menu when all of them are links (nothing is left to stay)', () => {
    expect(inlineOf(foldedRowActions([{ ...rename, inline: true }, open], () => true))).toEqual([])
  })

  it('leaves actions with no inline one as they are: all in the menu, as before', () => {
    const actions = [rename, { actionId: 'delete', label: 'Delete' }]
    expect(foldedRowActions(actions, () => true)).toBe(actions)
  })

  it('does not ask whether the swapped set fits when it is not needed', () => {
    const calls: number[] = []
    foldedRowActions([rename], () => { calls.push(1); return true })
    expect(calls).toEqual([])
  })
})
