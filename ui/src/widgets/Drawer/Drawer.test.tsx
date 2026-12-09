// @vitest-environment jsdom
/**
 * Regression guard for #37 — "Open Drawer closes spontaneously (reloadRoutes/Shell remount resets
 * Drawer isOpen state)". The Drawer is mounted inside the ShellRoute subtree, which React remounts on a
 * Layout refresh (and, until frontend 1.8.75, on every router-version bump). With isOpen in a
 * local useState that remount reset it to false and the open drawer vanished. Open-state now lives in a
 * module store, so unmounting + remounting the component keeps it open — proven below by NOT re-opening
 * it after the remount.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { closeLeaveRequest, registerLeaveEntry, useLeaveRequest } from '../../utils/leaveGuard'

import Drawer, { closeDrawer, openDrawer } from './Drawer'

// The real WidgetRenderer pulls the whole widget/data stack; the Drawer's open-state is independent of it.
// The widget offers a Cancel, as a form's footer does: it leaves through the drawer's own `close`.
vi.mock('../../components/WidgetRenderer', async () => {
  const { useDrawerContext } = await import('./DrawerContext')
  return {
    default: function Widget() {
      const { close } = useDrawerContext()
      return <div>drawer-widget<button onClick={close} type='button'>drawer-cancel</button></div>
    },
  }
})

afterEach(() => {
  act(() => { closeDrawer() })
  cleanup()
})

describe('Drawer — #37 open-state survives remount', () => {
  it('stays open after the host subtree unmounts + remounts (no re-open)', () => {
    const { unmount } = render(<Drawer />)
    // Closed initially -> renders nothing.
    expect(screen.queryByText('Deploy to fleet')).toBeNull()

    act(() => { openDrawer({ title: 'Deploy to fleet', widgetEndpoint: '/call?name=deploy' }) })
    expect(screen.queryByText('Deploy to fleet')).not.toBeNull()

    // Simulate the ShellRoute remount. We do NOT call openDrawer again.
    unmount()
    render(<Drawer />)

    // The module store kept isOpen=true, so the fresh mount is still open — this is the #37 fix
    // (a local useState would have reset to closed here).
    expect(screen.queryByText('Deploy to fleet')).not.toBeNull()

    // And an explicit close still works across the store.
    act(() => { closeDrawer() })
    expect(screen.queryByText('Deploy to fleet')).toBeNull()
  })
})

describe('Drawer — a form in it that holds changes', () => {
  const Asked = () => {
    const request = useLeaveRequest()
    return request ? <button onClick={request.proceed} type='button'>asked-leave</button> : null
  }
  const holding = (changed: number) => registerLeaveEntry({ changed: () => changed, name: () => undefined, saveDraft: undefined, scope: 'drawer', verb: () => 'create' })

  it('closes at once when nothing was changed', () => {
    render(<Drawer />)
    act(() => { openDrawer({ title: 'New thing', widgetEndpoint: '/call?name=new' }) })
    const unregister = holding(0)
    fireEvent.click(document.querySelector('.ant-drawer-close') as HTMLElement)
    unregister()
    expect(screen.queryByText('New thing')).toBeNull()
  })

  it('asks before the X, the mask or Escape close it, and closes only when the person leaves', () => {
    render(<><Drawer /><Asked /></>)
    act(() => { openDrawer({ title: 'New thing', widgetEndpoint: '/call?name=new' }) })
    const unregister = holding(2)
    fireEvent.click(document.querySelector('.ant-drawer-close') as HTMLElement)
    expect(screen.queryByText('New thing')).not.toBeNull()
    act(() => { screen.getByText('asked-leave').click() })
    act(() => { closeLeaveRequest() })
    unregister()
    expect(screen.queryByText('New thing')).toBeNull()
  })

  it('the Cancel a form offers asks the same question as the X, and closes only when the person leaves', () => {
    render(<><Drawer /><Asked /></>)
    act(() => { openDrawer({ title: 'New thing', widgetEndpoint: '/call?name=new' }) })
    const unregister = holding(1)
    fireEvent.click(screen.getByText('drawer-cancel'))
    expect(screen.queryByText('New thing')).not.toBeNull()
    act(() => { screen.getByText('asked-leave').click() })
    act(() => { closeLeaveRequest() })
    unregister()
    expect(screen.queryByText('New thing')).toBeNull()
  })

  it('CONTROL: the Cancel closes at once when nothing was changed', () => {
    render(<><Drawer /><Asked /></>)
    act(() => { openDrawer({ title: 'New thing', widgetEndpoint: '/call?name=new' }) })
    const unregister = holding(0)
    fireEvent.click(screen.getByText('drawer-cancel'))
    unregister()
    expect(screen.queryByText('asked-leave')).toBeNull()
    expect(screen.queryByText('New thing')).toBeNull()
  })

  it('is not asked when a finished write closes it (closeDrawer is the write\'s own close)', () => {
    render(<><Drawer /><Asked /></>)
    act(() => { openDrawer({ title: 'New thing', widgetEndpoint: '/call?name=new' }) })
    const unregister = holding(2)
    act(() => { closeDrawer() })
    unregister()
    expect(screen.queryByText('New thing')).toBeNull()
    expect(screen.queryByText('asked-leave')).toBeNull()
  })
})
