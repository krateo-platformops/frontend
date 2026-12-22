import { describe, expect, it } from 'vitest'

import type { WidgetAction } from '../../types/Widget'

import { visibleRowActions } from './RowActions'
import { serviceUnavailableReason } from './serviceAvailability'

const service = { id: 'del', method: 'DELETE', path: '/x', service: 'groups', type: 'service' } as WidgetAction
const rest = { id: 'r', resourceRefId: 'a', type: 'rest' } as unknown as WidgetAction
const actions = { rest: [rest], service: [service] } as never

describe('a service action that cannot be used is drawn disabled, with the reason', () => {
  it('names the reason for a service the install does not list, and for no service call at all', () => {
    expect(serviceUnavailableReason(service, (name) => name !== 'groups')).toMatch(/aren’t set up on this installation/)
    expect(serviceUnavailableReason(service, undefined)).toMatch(/aren’t set up/)
  })

  it('has none for a listed service, or for any other kind of action', () => {
    expect(serviceUnavailableReason(service, () => true)).toBeUndefined()
    expect(serviceUnavailableReason(rest, () => false)).toBeUndefined()
    expect(serviceUnavailableReason(undefined, () => false)).toBeUndefined()
  })

  it('a row action stays in its row, disabled, with that reason, and the others are untouched', () => {
    const unavailable = (action?: WidgetAction) => serviceUnavailableReason(action, () => false)
    const out = visibleRowActions([{ actionId: 'del', label: 'Delete' }, { actionId: 'r', label: 'Other' }], () => undefined, actions, unavailable)
    expect(out[0]).toMatchObject({ disabled: true })
    expect(out[0].disabledReason).toMatch(/aren’t set up/)
    expect(out[1].disabled).toBeUndefined()
  })

  it('without the check, a row action is left as authored (control)', () => {
    expect(visibleRowActions([{ actionId: 'del', label: 'Delete' }], () => undefined, actions)[0].disabled).toBeUndefined()
  })
})
