// @vitest-environment jsdom
/** Radio: options that carry a description or a warning are cards; without either it is the antd group. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import type { WidgetProps } from '../../types/Widget'

import Radio, { type RadioWidgetData } from './Radio'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const radio = (options: RadioWidgetData['options'], onFinish: (values: unknown) => void = () => undefined) => (
  <Form onFinish={onFinish}>
    <Radio {...({ uid: 'u', widgetData: { label: 'Group', name: 'group', options } } as unknown as WidgetProps<RadioWidgetData>)} />
    <button type='submit'>Send</button>
  </Form>
)

describe('Radio cards', () => {
  it('shows each option\'s description and warning under its label, and picks like a radio', async () => {
    const seen: unknown[] = []
    render(radio([
      { description: 'Signs in and sees what is shared.', label: 'Portal access only', value: 'portal' },
      { description: 'Can do everything on the cluster.', label: 'Administrator', value: 'admin', warning: 'Full cluster administrator' },
    ], (values) => { seen.push(values) }))
    expect(screen.getByText('Signs in and sees what is shared.')).toBeTruthy()
    expect(screen.getByText('Full cluster administrator')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Administrator/ }))
    fireEvent.click(screen.getByText('Send'))
    await waitFor(() => { expect(seen).toEqual([{ group: 'admin' }]) })
  })

  it('CONTROL: options with neither are the antd radio group, no cards', () => {
    const { container } = render(radio([{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]))
    expect(container.querySelector('[class*="choiceCard"]')).toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(2)
  })

  it('a disabled option cannot be picked', () => {
    render(radio([{ description: 'x', disabled: true, label: 'A', value: 'a' }, { description: 'y', label: 'B', value: 'b' }]))
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /A/ }).disabled).toBe(true)
  })
})
