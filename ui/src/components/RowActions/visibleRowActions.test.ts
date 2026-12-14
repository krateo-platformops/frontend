import { describe, expect, it } from 'vitest'

import { visibleRowActions } from './RowActions'

const row = (fields: Record<string, unknown>) => (key: string) => fields[key]

describe('visibleRowActions disabledReasonValueKey', () => {
  const actions = [{ actionId: 'go', disabledReason: 'Static', disabledReasonValueKey: 'why', disabledWhenKey: 'locked', label: 'Go' }]

  it('a non-empty row field disables the action with that text', () => {
    expect(visibleRowActions(actions, row({ why: 'Needs a CRD' }))[0]).toMatchObject({ disabled: true, disabledReason: 'Needs a CRD' })
  })

  it('a blank or non-string field falls back to disabledWhenKey and the static reason', () => {
    expect(visibleRowActions(actions, row({ why: '  ', locked: 'true' }))[0]).toMatchObject({ disabled: true, disabledReason: 'Static' })
    expect(visibleRowActions(actions, row({ why: 3 }))[0].disabled).toBeUndefined()
  })

  it('a hidden action stays hidden whatever the reason field says', () => {
    expect(visibleRowActions([{ ...actions[0], visibleWhenKey: 'show' }], row({ why: 'x' }))).toEqual([])
  })
})
