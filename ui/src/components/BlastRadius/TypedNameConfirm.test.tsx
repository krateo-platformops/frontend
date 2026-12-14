// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildConfirmModalProps } from '../../hooks/confirmModalProps'
import { createTypedName, typedNameMatches } from '../../hooks/typedName'

import TypedNameConfirm from './TypedNameConfirm'

afterEach(cleanup)

describe('typed-name confirmation', () => {
  it('matches the exact name, ignoring surrounding spaces only', () => {
    const typed = createTypedName('payments-api')
    expect(typedNameMatches(typed)).toBe(false)
    typed.value = 'payments-api'
    expect(typedNameMatches(typed)).toBe(true)
    typed.value = '  payments-api '
    expect(typedNameMatches(typed)).toBe(true)
    typed.value = 'Payments-API'
    expect(typedNameMatches(typed)).toBe(false)
    typed.value = 'payments'
    expect(typedNameMatches(typed)).toBe(false)
  })

  it('an empty expected name never matches', () => {
    expect(typedNameMatches(createTypedName('  '))).toBe(false)
  })

  it('names what to type and says nothing is wrong until something is typed', () => {
    render(<TypedNameConfirm typed={createTypedName('payments-api')} />)
    expect(screen.getByText('Type payments-api to confirm')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows one line when what is typed is not the name, and clears it on a match; each keystroke asks the dialog to refresh', () => {
    const typed = createTypedName('payments-api')
    typed.refresh = vi.fn()
    render(<TypedNameConfirm typed={typed} />)
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'payments' } })
    expect(screen.getByRole('alert').textContent).toContain('payments-api')
    fireEvent.change(input, { target: { value: 'payments-api' } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(typed.refresh).toHaveBeenCalledTimes(2)
    expect(typedNameMatches(typed)).toBe(true)
  })
})

describe('the dialog with a typed-name gate', () => {
  it('disables OK until the name matches, and OK refuses while it does not', async () => {
    const onOk = vi.fn()
    const typed = createTypedName('payments-api')
    const mismatched = buildConfirmModalProps(undefined, onOk, vi.fn(), undefined, undefined, undefined, typed)
    expect(mismatched.okButtonProps?.disabled).toBe(true)
    await expect((mismatched.onOk as () => Promise<void>)()).rejects.toThrow()
    expect(onOk).not.toHaveBeenCalled()

    typed.value = 'payments-api'
    const matched = buildConfirmModalProps(undefined, onOk, vi.fn(), undefined, undefined, undefined, typed)
    expect(matched.okButtonProps?.disabled).toBe(false)
    ;(matched.onOk as () => void)()
    expect(onOk).toHaveBeenCalledOnce()
  })

  it('keeps danger styling beside the disabled flag', () => {
    const typed = createTypedName('x')
    const props = buildConfirmModalProps(undefined, vi.fn(), vi.fn(), undefined, true, undefined, typed)
    expect(props.okButtonProps).toMatchObject({ danger: true, disabled: true })
  })

  it('without the gate the dialog is what it was', () => {
    const props = buildConfirmModalProps(undefined, vi.fn(), vi.fn())
    expect(props.okButtonProps).toBeUndefined()
  })
})
