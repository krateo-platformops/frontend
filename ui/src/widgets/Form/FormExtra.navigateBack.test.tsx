// @vitest-environment jsdom
/**
 * `buttonConfig.secondary.navigateBack`: Cancel goes back one step in the app's own history, to where the person started, and falls
 * back to `navigateTo` when there is no such step. Run against a REAL browser router in jsdom, because the rule reads react-router's
 * own `history.state.idx`, which a memory router does not write: the history the person actually has is the subject.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { createBrowserRouter, RouterProvider, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Drawer, { closeDrawer, openDrawer } from '../Drawer/Drawer'

import { appHistorySteps, cancelDestinationOf } from './cancelNavigation'
import { FormExtra } from './FormExtra'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div>drawer-widget</div> }))

const FALLBACK = '/blueprints'

/** The form page: its action bar with the Cancel under test, and where the router is now. */
const FormPage = ({ secondary }: { secondary: Record<string, unknown> }) => {
  const location = useLocation()

  return (
    <div>
      <span data-testid='at'>{location.pathname}</span>
      <FormExtra buttonConfig={{ primary: { label: 'Create' }, secondary: { label: 'Cancel', ...secondary } }} />
    </div>
  )
}

/** A page that links on to the form, as a dashboard, an alert or a header's picker does. */
const Start = () => {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <div>
      <span data-testid='at'>{location.pathname}</span>
      <button onClick={() => { void navigate('/form') }} type='button'>open-form</button>
    </div>
  )
}

const open = (secondary: Record<string, unknown>) => {
  const router = createBrowserRouter([
    { element: <Start />, path: '/dashboard' },
    { element: <Start />, path: '/alerts' },
    { element: <FormPage secondary={secondary} />, path: '/form' },
    { element: <div data-testid='at'>fallback</div>, path: FALLBACK },
  ])
  render(<RouterProvider router={router} />)
  void router
  return router
}

const at = () => screen.getByTestId('at').textContent
const press = (name: string) => act(() => { screen.getByRole('button', { name }).click() })
const cancel = () => press('Cancel')

beforeEach(() => {
  // A fresh document: no state from an earlier test's history.
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  act(() => { closeDrawer() })
  cleanup()
})

describe('Cancel with navigateBack', () => {
  for (const origin of ['/dashboard', '/alerts']) {
    it(`goes back to ${origin}, where the person started, and not to the fallback`, async () => {
      window.history.replaceState(null, '', origin)
      open({ navigateBack: true, navigateTo: FALLBACK })
      expect(at()).toBe(origin)
      press('open-form')
      expect(at()).toBe('/form')
      cancel()
      await waitFor(() => { expect(at()).toBe(origin) })
    })
  }

  it('from a deep link (the form is the first entry, no state at all): goes to navigateTo', () => {
    window.history.replaceState(null, '', '/form')
    open({ navigateBack: true, navigateTo: FALLBACK })
    expect(appHistorySteps()).toBe(0)
    cancel()
    expect(at()).toBe('fallback')
  })

  it('from a direct page load (the first entry, idx 0): goes to navigateTo', () => {
    window.history.replaceState({ idx: 0, key: 'default', usr: null }, '', '/form')
    open({ navigateBack: true, navigateTo: FALLBACK })
    expect(appHistorySteps()).toBe(0)
    cancel()
    expect(at()).toBe('fallback')
  })

  it('with no step back and no navigateTo: the button resets the form, as it does without navigateBack', () => {
    window.history.replaceState(null, '', '/form')
    open({ navigateBack: true })
    expect(screen.getByRole('button', { name: 'Cancel' }).getAttribute('type')).toBe('reset')
  })

  it('opened directly with nowhere to go back to (a public page): Cancel stays on the page and only resets the form', () => {
    window.history.replaceState(null, '', '/form')
    open({ navigateBack: true })
    expect(appHistorySteps()).toBe(0)
    cancel()
    expect(at()).toBe('/form')
  })

  it('is absent by default: navigateTo goes to the path even when there is history behind it', () => {
    window.history.replaceState(null, '', '/dashboard')
    open({ navigateTo: FALLBACK })
    press('open-form')
    cancel()
    expect(at()).toBe('fallback')
  })
})

describe('what is a history step', () => {
  it('opening and closing a drawer is not one: the step count and the entry are unchanged', () => {
    window.history.replaceState(null, '', '/dashboard')
    open({})
    const before = { length: window.history.length, steps: appHistorySteps(), url: window.location.href }
    render(<Drawer />)
    act(() => { openDrawer({ title: 'Create composition', widgetEndpoint: '/call?name=picker' }) })
    expect(screen.queryByText('Create composition')).not.toBeNull()
    act(() => { closeDrawer() })
    expect({ length: window.history.length, steps: appHistorySteps(), url: window.location.href }).toEqual(before)
  })

  it('a drawer opened over the origin, then the form: Cancel still goes back to the origin', async () => {
    window.history.replaceState(null, '', '/alerts')
    open({ navigateBack: true, navigateTo: FALLBACK })
    render(<Drawer />)
    act(() => { openDrawer({ title: 'Create composition', widgetEndpoint: '/call?name=picker' }) })
    act(() => { closeDrawer() })
    press('open-form')
    cancel()
    await waitFor(() => { expect(at()).toBe('/alerts') })
  })
})

describe('cancelDestinationOf', () => {
  it('is nothing without navigateTo and without a step back', () => {
    window.history.replaceState(null, '', '/')
    expect(cancelDestinationOf({})).toBeNull()
    expect(cancelDestinationOf({ navigateBack: true })).toBeNull()
  })

  it('is a path with navigateTo alone, and back with navigateBack when there is a step', () => {
    expect(cancelDestinationOf({ navigateTo: FALLBACK })).toEqual({ kind: 'to', path: FALLBACK })
    window.history.replaceState({ idx: 2 }, '', '/')
    expect(cancelDestinationOf({ navigateBack: true, navigateTo: FALLBACK })).toEqual({ kind: 'back' })
  })
})
