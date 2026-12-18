/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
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

describe('visibleRowActions: a target the row cannot fill', () => {
  const target = { apiVersion: '${apiVersion}', name: '${name}', namespace: '${namespace}', resource: '${resource}' }
  const actions = { rest: [{ id: 'pause', resourceRefId: 'pause-ref', target, type: 'rest' }] } as never
  const full = { apiVersion: 'v1', name: 'shop', namespace: 'ns', resource: 'webapps' }

  it('a row that names its object keeps the action enabled', () => {
    expect(visibleRowActions([{ actionId: 'pause', label: 'Pause' }], row(full), actions)).toEqual([{ actionId: 'pause', label: 'Pause' }])
  })

  it('a row that cannot name its object drops an action that gives no reason', () => {
    expect(visibleRowActions([{ actionId: 'pause', label: 'Pause' }], row({ ...full, name: '' }), actions)).toEqual([])
  })

  it('an action that declares a reason stays, disabled, with that reason', () => {
    expect(visibleRowActions([{ actionId: 'pause', disabledReason: 'This row names no object', label: 'Pause' }], row({ ...full, name: '' }), actions))
      .toEqual([{ actionId: 'pause', disabled: true, disabledReason: 'This row names no object', label: 'Pause' }])
  })

  it('the row\'s own reason key wins over the static reason, and the action is disabled', () => {
    i18n.addResources('en', 'translation', { 'test.reason.nobject': 'No object on {kind}' })
    const rowAction = { actionId: 'pause', disabledReason: 'Static', disabledReasonKeyField: 'why', disabledReasonParamsField: 'whyParams', label: 'Pause' }
    expect(visibleRowActions([rowAction], row({ ...full, name: '', why: 'test.reason.nobject', whyParams: { kind: 'Web' } }), actions)[0])
      .toMatchObject({ disabled: true, disabledReason: 'No object on Web' })
  })

  it('a hidden action stays hidden even where it has a reason', () => {
    expect(visibleRowActions([{ actionId: 'pause', disabledReason: 'x', label: 'Pause', visibleWhenKey: 'show' }], row({ ...full, name: '' }), actions)).toEqual([])
  })
})
