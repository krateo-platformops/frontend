import { beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '../../i18n'

import { visibleRowActions } from './RowActions'

const row = (fields: Record<string, unknown>) => (key: string) => fields[key]

describe('visibleRowActions disabledReasonKeyField', () => {
  beforeEach(() => { i18n.addResources('en', 'translation', { 'test.reason.crd': 'Needs the {crd} CRD' }) })

  const actions = [{ actionId: 'go', disabledReason: 'Static', disabledReasonKeyField: 'why', disabledReasonParamsField: 'whyParams', disabledWhenKey: 'locked', label: 'Go' }]

  it('a non-empty key on the row disables the action with the catalog message, filled from the params (object or JSON text)', () => {
    expect(visibleRowActions(actions, row({ why: 'test.reason.crd', whyParams: { crd: 'redis' } }))[0]).toMatchObject({ disabled: true, disabledReason: 'Needs the redis CRD' })
    expect(visibleRowActions(actions, row({ why: 'test.reason.crd', whyParams: '{"crd":"pg"}' }))[0]).toMatchObject({ disabled: true, disabledReason: 'Needs the pg CRD' })
  })

  it('a key the catalog lacks falls back to disabledReason, never the key', () => {
    expect(visibleRowActions(actions, row({ why: 'no.such.key' }))[0]).toMatchObject({ disabled: true, disabledReason: 'Static' })
  })

  it('a blank or non-string field falls back to disabledWhenKey and the static reason', () => {
    expect(visibleRowActions(actions, row({ locked: 'true', why: '  ' }))[0]).toMatchObject({ disabled: true, disabledReason: 'Static' })
    expect(visibleRowActions(actions, row({ why: 3 }))[0].disabled).toBeUndefined()
  })

  it('a hidden action stays hidden whatever the reason field says', () => {
    expect(visibleRowActions([{ ...actions[0], visibleWhenKey: 'show' }], row({ why: 'test.reason.crd' }))).toEqual([])
  })
})
