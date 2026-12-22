// @vitest-environment jsdom
/**
 * `mountActionId` (FE-C7): an action that runs once when the button first appears, without a click, and only
 * when it would not ask anything (mountAction.ts).
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

import type { ButtonWidgetData } from './Button'
import { mayRunOnMount } from './mountAction'

const handleAction = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction, isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ notification: { error: vi.fn() } }) }))
vi.mock('../../components/Agentiko/licence', () => ({ useAgentikoCreditNote: () => undefined, useAgentikoLicensed: () => true, useAgentikoUnreachable: () => false }))
vi.mock('../../stepup/useResumeStepUp', () => ({ useResumeStepUp: vi.fn() }))

const { default: Button } = await import('./Button')

const ref = (verb: 'GET' | 'PUT', id = 'visit') => ({ allowed: true, id, path: '/call?x', payload: {}, verb })
const refs = (verb: 'GET' | 'PUT'): ResourcesRefs => ({ items: [ref(verb)] })

const data = (action: Record<string, unknown>, extra: Record<string, unknown> = {}): ButtonWidgetData => ({
  actions: { rest: [{ id: 'visit', resourceRefId: 'visit', type: 'rest', ...action }] },
  clickActionId: 'visit',
  mountActionId: 'visit',
  ...extra,
} as unknown as ButtonWidgetData)

const renderButton = (widgetData: ButtonWidgetData, resourcesRefs: ResourcesRefs) =>
  render(<Button resourcesRefs={resourcesRefs} uid='b' widget={{} as never} widgetData={widgetData} />)

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined) })
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  handleAction.mockClear()
})

describe('mayRunOnMount', () => {
  it('a read runs unless it asks for confirmation', () => {
    expect(mayRunOnMount({ resourceRefId: 'visit' }, refs('GET'))).toBe(true)
    expect(mayRunOnMount({ requireConfirmation: true, resourceRefId: 'visit' }, refs('GET'))).toBe(false)
  })

  it('a write NEVER runs on mount: not with confirmAgentOnly, not with any other flag', () => {
    expect(mayRunOnMount({ confirmAgentOnly: true, resourceRefId: 'visit' } as never, refs('PUT'))).toBe(false)
    expect(mayRunOnMount({ resourceRefId: 'visit' }, refs('PUT'))).toBe(false)
    for (const verb of ['POST', 'PATCH', 'DELETE'] as const) {
      expect(mayRunOnMount({ confirmAgentOnly: true, resourceRefId: 'visit' } as never, { items: [{ ...ref('PUT'), verb }] })).toBe(false)
    }
  })

  it('a copy action never runs on mount', () => {
    expect(mayRunOnMount({ resourceRefId: 'visit', type: 'copy' }, refs('GET'))).toBe(false)
    // A change to a service never runs on mount: nobody pressed anything, and it carries the person's token.
    expect(mayRunOnMount({ type: 'service' }, { items: [] })).toBe(false)
    expect(mayRunOnMount({ resourceRefId: 'visit', type: 'service' }, refs('GET'))).toBe(false)
  })

  it('an action whose ref is not there does not run', () => {
    expect(mayRunOnMount({ resourceRefId: 'other' }, refs('GET'))).toBe(false)
    expect(mayRunOnMount({ resourceRefId: 'visit' }, { items: [] })).toBe(false)
  })
})

describe('the Button mount action', () => {
  it('runs a read once on mount, without a click, and not again when the widget re-renders', () => {
    const widgetData = data({})
    const { rerender } = renderButton(widgetData, refs('GET'))
    expect(handleAction).toHaveBeenCalledTimes(1)
    rerender(<Button resourcesRefs={refs('GET')} uid='b' widget={{} as never} widgetData={widgetData} />)
    expect(handleAction).toHaveBeenCalledTimes(1)
  })

  it('refuses a write at runtime, even with confirmAgentOnly, and says so in the console', () => {
    renderButton(data({ confirmAgentOnly: true }), refs('PUT'))
    expect(handleAction).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('A write never runs on mount'))
  })

  it('a read that asks for confirmation is not run either', () => {
    renderButton(data({ requireConfirmation: true }), refs('GET'))
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('a button with no mountActionId runs nothing on mount', () => {
    renderButton(data({}, { label: 'Go', mountActionId: undefined }), refs('GET'))
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('with no label and no icon it draws nothing; with a label it is the button it always was', () => {
    const bare = renderButton(data({}), refs('GET'))
    expect(bare.container.querySelector('button')).toBeNull()
    cleanup()
    renderButton(data({}, { label: 'Visit' }), refs('GET'))
    expect(screen.getByRole('button', { name: 'Visit' })).toBeTruthy()
  })
})
