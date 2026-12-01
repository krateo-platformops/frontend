// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Modal, { closeModal, openModal } from './Modal'
import { useModalContext } from './ModalContext'

const Probe = () => {
  const { insideModal } = useModalContext()

  return <div data-testid='host'>{insideModal ? 'in-modal' : 'outside'}</div>
}

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <Probe /> }))

afterEach(() => { vi.restoreAllMocks() })

describe('Modal', () => {
  it('marks its content as inside a Modal, and closeModal() closes it', async () => {
    render(<Modal />)
    act(() => { openModal({ title: 'T', widgetEndpoint: '/x' }) })
    expect(screen.getByTestId('host').textContent).toBe('in-modal')
    act(() => { closeModal() })
    // antd keeps the node through its close transition; the dialog is hidden once closed.
    await vi.waitFor(() => {
      const host = screen.queryByTestId('host')
      expect(host === null || host.closest('.ant-modal-wrap')?.getAttribute('style')?.includes('display: none')).toBe(true)
    })
  })
})
