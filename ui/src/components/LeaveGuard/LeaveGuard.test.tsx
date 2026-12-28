// @vitest-environment jsdom
/** A page form with changes is asked about when the address stops reading the same page: another path, or another namespace or project scope. */
import { act, cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import { closeLeaveRequest, registerLeaveEntry } from '../../utils/leaveGuard'

import LeaveGuard from './LeaveGuard'

let drop: (() => void) | undefined
afterEach(() => {
  drop?.()
  closeLeaveRequest()
  cleanup()
})

const open = (changed: number, saveDraft?: () => boolean) => {
  drop = registerLeaveEntry({ changed: () => changed, name: () => undefined, saveDraft, scope: 'page', verb: () => 'update' })
  const router = createMemoryRouter([{ element: <LeaveGuard />, path: '*' }], { initialEntries: ['/access/anna?ns=a&projects=p'] })
  render(<RouterProvider router={router} />)
  return async (to: string) => {
    await act(() => router.navigate(to))
    return { asked: screen.queryByRole('dialog') !== null, at: `${router.state.location.pathname}${router.state.location.search}` }
  }
}

describe('LeaveGuard and the query', () => {
  it.each([
    ['another namespace', '/access/anna?ns=b&projects=p'],
    ['another scope', '/access/anna?ns=a&projects=q'],
    ['the scope removed', '/access/anna?ns=a'],
    ['another namespace by the long name', '/access/anna?ns=a&projects=p&namespace=b'],
    ['another path', '/access/bruno?ns=a&projects=p'],
  ])('%s: asked, and the address stays until the person answers', async (_what, to) => {
    const go = open(1)
    expect(await go(to)).toEqual({ asked: true, at: '/access/anna?ns=a&projects=p' })
  })

  it.each([
    ['a tab', '/access/anna?ns=a&projects=p&tab=2'],
    ['a filter', '/access/anna?ns=a&projects=p&status=open'],
    ['a search', '/access/anna?ns=a&projects=p&q=web'],
    ['a page number', '/access/anna?ns=a&projects=p&page=3'],
    ['the same query in another order', '/access/anna?projects=p&ns=a'],
  ])('%s: not asked', async (_what, to) => {
    const go = open(1)
    expect(await go(to)).toEqual({ asked: false, at: to })
  })

  it.each([
    ['another namespace', '/access/anna?ns=b&projects=p', false],
    ['another path', '/access/bruno', true],
  ])('a form that keeps drafts, %s: saving a draft is offered only when it comes back under the same scope', async (_what, to, offered) => {
    const go = open(1, () => true)
    expect((await go(to)).asked).toBe(true)
    expect(screen.queryByRole('button', { name: /save draft/i }) !== null).toBe(offered)
  })

  it('a form with no changes: not asked', async () => {
    const go = open(0)
    expect(await go('/access/anna?ns=b')).toEqual({ asked: false, at: '/access/anna?ns=b' })
  })
})
