// @vitest-environment jsdom
/** Input `generate` and `confirm`: a generated password, and a second field that must match it. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import type { WidgetProps } from '../../types/Widget'

import Input, { type InputWidgetData } from './Input'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const field = (widgetData: Partial<InputWidgetData>) => <Input {...({ uid: 'u', widgetData: { label: 'Password', name: 'password', type: 'password', ...widgetData } } as unknown as WidgetProps<InputWidgetData>)} />

const inForm = (widgetData: Partial<InputWidgetData>, onFinish: (values: unknown) => void = () => undefined) => (
  <MemoryRouter>
    <Form onFinish={onFinish}>
      {field(widgetData)}
      <button type='submit'>Send</button>
    </Form>
  </MemoryRouter>
)

describe('Input password: generate', () => {
  it('Generate fills the field with a 20-character password and shows it', async () => {
    render(inForm({ generate: true }))
    const box = screen.getByLabelText<HTMLInputElement>('Password')
    expect(box.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => { expect(box.value).toHaveLength(20) })
    await waitFor(() => { expect(box.type).toBe('text') })
  })

  it('puts the password nowhere but the field: not in the URL, not in storage', async () => {
    const before = window.location.href
    render(inForm({ generate: true }))
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    const box = screen.getByLabelText<HTMLInputElement>('Password')
    await waitFor(() => { expect(box.value).toHaveLength(20) })
    expect(window.location.href).toBe(before)
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(box.value)
  })

  it('CONTROL: without generate there is no button, and a non-password type ignores it', () => {
    render(inForm({}))
    expect(screen.queryByRole('button', { name: 'Generate' })).toBeNull()
    cleanup()
    render(inForm({ generate: true, type: 'text' }))
    expect(screen.queryByRole('button', { name: 'Generate' })).toBeNull()
  })
})

describe('Input password: confirm', () => {
  it('does not submit while the two differ, and submits, without the second, once they match', async () => {
    const seen: unknown[] = []
    render(inForm({ confirm: true }, (values) => { seen.push(values) }))
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-one' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'secret-two' } })
    fireEvent.click(screen.getByText('Send'))
    await waitFor(() => { expect(screen.getByText('The two passwords do not match.')).toBeTruthy() })
    expect(seen).toEqual([])
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'secret-one' } })
    await waitFor(() => { expect(screen.queryByText('The two passwords do not match.')).toBeNull() })
    fireEvent.click(screen.getByText('Send'))
    await waitFor(() => { expect(seen).toEqual([{ password: 'secret-one' }]) })
  })

  it('a generated password fills the confirmation too', async () => {
    const seen: unknown[] = []
    render(inForm({ confirm: true, generate: true }, (values) => { seen.push(values) }))
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => { expect(screen.getByLabelText<HTMLInputElement>('Confirm password').value).toHaveLength(20) })
    fireEvent.click(screen.getByText('Send'))
    await waitFor(() => { expect(seen).toHaveLength(1) })
  })

  it('CONTROL: without confirm there is no second field', () => {
    render(inForm({}))
    expect(screen.queryByLabelText('Confirm password')).toBeNull()
  })
})
