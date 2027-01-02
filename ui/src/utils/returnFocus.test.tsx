// @vitest-environment jsdom
/**
 * Closing what an action opened (a drawer, a dialog) gives the focus back to the control that opened it, or to the page's title when
 * that control is gone. Before, it fell to `<body>`, and the next Tab started at the top of the page.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Drawer, { closeDrawer, openDrawer } from '../widgets/Drawer/Drawer'
import Modal, { closeModal, openModal } from '../widgets/Modal/Modal'

vi.mock('../components/WidgetRenderer', () => ({ default: () => <input aria-label='In the layer' /> }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

const LAYERS = [
  { close: closeDrawer, closer: '.ant-drawer-close', name: 'a drawer', open: () => { openDrawer({ title: 'Create', widgetEndpoint: '/call?name=create' }) } },
  { close: closeModal, closer: '.ant-modal-close', name: 'a dialog', open: () => { openModal({ title: 'Create', widgetEndpoint: '/call?name=create' }) } },
]

afterEach(() => {
  act(() => {
    closeDrawer()
    closeModal()
  })
  cleanup()
})

const page = (open: () => void, withOpener = true) => (
  <>
    <main>
      <h1>Groups</h1>
      {withOpener ? <button onClick={open} type='button'>Create a group</button> : null}
    </main>
    <textarea aria-label='Message' />
    <Drawer />
    <Modal />
  </>
)

describe.each(LAYERS)('the focus after $name closes', ({ close, closer, open }) => {
  const opened = () => {
    const view = render(page(open))
    const opener = screen.getByRole('button', { name: 'Create a group' })
    opener.focus()
    fireEvent.click(opener)
    act(() => { screen.getByLabelText('In the layer').focus() })
    expect(document.activeElement).not.toBe(opener)
    return { ...view, opener }
  }

  it('is on the control that opened it, each time', async () => {
    const { opener } = opened()
    fireEvent.click(document.querySelector(closer)!)
    await waitFor(() => { expect(document.activeElement).toBe(opener) })

    fireEvent.click(opener)
    act(() => { screen.getByLabelText('In the layer').focus() })
    act(() => { close() })
    await waitFor(() => { expect(document.activeElement).toBe(opener) })
  })

  it('is on the page’s title when that control is gone', async () => {
    const { rerender } = opened()
    rerender(page(open, false))
    act(() => { close() })
    await waitFor(() => { expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Groups' })) })
  })
})

it('CONTROL: a drawer that closes leaves the focus where the person put it, outside the drawer', () => {
  render(page(LAYERS[0].open))
  fireEvent.click(screen.getByRole('button', { name: 'Create a group' }))
  const message = screen.getByLabelText('Message')
  act(() => { message.focus() })
  act(() => { closeDrawer() })
  expect(document.activeElement).toBe(message)
})
