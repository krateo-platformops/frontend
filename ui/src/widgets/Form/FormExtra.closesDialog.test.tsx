// @vitest-environment jsdom
/**
 * `buttonConfig.secondary.closesDialog`: in a Modal the secondary button is a Cancel that closes it. Outside a Modal the flag says
 * nothing and the button is the Reset it always was.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ModalProvider } from '../Modal/ModalContext'

import { FormExtra } from './FormExtra'

afterEach(cleanup)

const closed = vi.fn()
window.addEventListener('closeModal', closed)

const bar = (secondary: Record<string, unknown>, insideModal: boolean) => {
  const extra = <FormExtra buttonConfig={{ primary: { label: 'Scale' }, secondary }} />
  return render(<MemoryRouter>{insideModal ? <ModalProvider>{extra}</ModalProvider> : extra}</MemoryRouter>)
}

describe('FormExtra secondary.closesDialog', () => {
  it('in a Modal it is a Cancel button that closes the dialog, and does not reset', () => {
    closed.mockClear()
    bar({ closesDialog: true }, true)
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    expect(cancel.getAttribute('type')).toBe('button')
    fireEvent.click(cancel)
    expect(closed).toHaveBeenCalledOnce()
  })

  it('its own label wins over the default Cancel', () => {
    bar({ closesDialog: true, label: 'Not now' }, true)
    expect(screen.getByRole('button', { name: 'Not now' })).not.toBeNull()
  })

  it('outside a Modal the flag changes nothing: it is the Reset', () => {
    closed.mockClear()
    bar({ closesDialog: true }, false)
    const reset = screen.getByRole('button', { name: 'Reset' })
    expect(reset.getAttribute('type')).toBe('reset')
    fireEvent.click(reset)
    expect(closed).not.toHaveBeenCalled()
  })

  it('without the flag, in a Modal, it is still the Reset', () => {
    bar({}, true)
    expect(screen.getByRole('button', { name: 'Reset' }).getAttribute('type')).toBe('reset')
  })

  it('hidden still hides it', () => {
    bar({ closesDialog: true, hidden: true }, true)
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  })
})
