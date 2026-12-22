// @vitest-environment jsdom
/**
 * `readOnly: true` (JSON Schema) on a scalar: the field is a row that shows its value, has no control
 * to change it, and is still sent with the rest.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form as AntdForm } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { isReadOnlyScalar } from './readOnlyField'
import { SchemaFields } from './SchemaFields'

afterEach(() => { cleanup() })

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})

const SCHEMA: JSONSchema4 = {
  properties: {
    cluster: { readOnly: true, title: 'Cluster', type: 'string' },
    enabled: { readOnly: true, title: 'Enabled', type: 'boolean' },
    name: { title: 'Name', type: 'string' },
    region: { readOnly: true, title: 'Region', type: 'string' },
  },
  required: ['cluster', 'region'],
  type: 'object',
}

const mount = (initialValues: Record<string, unknown>) => {
  const onFinish = vi.fn()
  const Harness = () => {
    const [form] = AntdForm.useForm()
    return (
      <AntdForm form={form} initialValues={initialValues} onFinish={onFinish}>
        <SchemaFields schema={SCHEMA} />
        <button type='submit'>submit</button>
      </AntdForm>
    )
  }
  const view = render(<Harness />)
  return { ...view, onFinish }
}

describe('a read-only field', () => {
  it('is a scalar marked readOnly; a list, an object or an unmarked field is not', () => {
    expect(isReadOnlyScalar({ readOnly: true, type: 'integer' })).toBe(true)
    expect(isReadOnlyScalar({ readOnly: true, type: 'array' })).toBe(false)
    expect(isReadOnlyScalar({ properties: {}, readOnly: true, type: 'object' })).toBe(false)
    expect(isReadOnlyScalar({ type: 'string' })).toBe(false)
  })

  it('shows its value as text, with no control to change it', () => {
    const { container } = mount({ cluster: 'eu-prod', enabled: true })
    expect(container.querySelector('input#cluster')).toBeNull()
    expect(container.querySelector('button#enabled')).toBeNull()
    const shown = [...container.querySelectorAll('[data-form-read-only]')].map((each) => each.textContent)
    // Required first (cluster, region), then the optional ones.
    expect(shown).toEqual(['eu-prod', 'Not set', 'On'])
    expect(container.querySelector('input#name')).not.toBeNull()
  })

  it('is sent with the rest, and an empty one does not hold the submit up, required or not', async () => {
    const { container, onFinish } = mount({ cluster: 'eu-prod', enabled: true })
    fireEvent.change(container.querySelector('input#name') as HTMLInputElement, { target: { value: 'orders' } })
    fireEvent.click(screen.getByText('submit'))
    await waitFor(() => { expect(onFinish).toHaveBeenCalled() })
    expect(onFinish.mock.calls[0][0]).toMatchObject({ cluster: 'eu-prod', enabled: true, name: 'orders' })
  })
})
