// @vitest-environment jsdom
/**
 * An `objectFields` entry with `reorderable`, `fixedRows` and `hiddenFields`: a list whose rows are
 * known to the page (the sections of a dashboard) and are only to be set — ordered, switched — not
 * made or deleted. The rows open, Move up / Move down on each, no Add and no Remove, and the fields
 * that identify a row ride with it without being drawn.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form as AntdForm } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { applyFieldConfig } from './fieldConfig'
import { SchemaFields } from './SchemaFields'

afterEach(() => { cleanup() })

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

/* eslint-disable sort-keys/sort-keys-fix */
const SCHEMA: JSONSchema4 = {
  type: 'object',
  properties: {
    sections: {
      type: 'array',
      title: 'Sections',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          visible: { type: 'boolean', title: 'Show' },
          collapsed: { type: 'boolean', title: 'Collapsed by default' },
        },
      },
    },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const ROWS = [
  { collapsed: false, id: 'stats', label: 'Stat cards', visible: true },
  { collapsed: false, id: 'health', label: 'Health', visible: true },
  { collapsed: true, id: 'needs', label: 'Needs you', visible: false },
]

/** The form as the Form widget reads it on submit: the whole store (`getFieldsValue(true)`), not only the drawn fields. */
const Harness = ({ onFinish, schema }: { onFinish: (values: unknown) => void; schema: JSONSchema4 }) => {
  const [form] = AntdForm.useForm()
  return (
    <AntdForm form={form} initialValues={{ sections: ROWS }}>
      <SchemaFields schema={schema} />
      <button onClick={() => { onFinish(form.getFieldsValue(true)) }} type='button'>submit</button>
    </AntdForm>
  )
}

const mount = (entry: Record<string, unknown>) => {
  const onFinish = vi.fn()
  const schema = applyFieldConfig(structuredClone(SCHEMA), { objectFields: [{ displayField: 'label', path: 'sections', ...entry }] })!
  render(<Harness onFinish={onFinish} schema={schema} />)
  return onFinish
}
const FIXED = { fixedRows: true, hiddenFields: ['id', 'label'], reorderable: true }
const submitted = async (onFinish: ReturnType<typeof vi.fn>) => {
  fireEvent.click(screen.getByText('submit'))
  await waitFor(() => { expect(onFinish).toHaveBeenCalled() })
  return (onFinish.mock.calls[0][0] as { sections: Array<{ id: string }> }).sections
}

describe('a reorderable, fixed list of objects', () => {
  it('opens every row, even at three rows, and draws the title and the switches but not the identifying fields', () => {
    mount(FIXED)
    expect(screen.getByText('Stat cards')).toBeTruthy()
    expect(screen.getAllByText('Show')).toHaveLength(3)
    expect(screen.getAllByText('Collapsed by default')).toHaveLength(3)
    expect(document.getElementById('sections_0_id')).toBeNull()
    expect(document.getElementById('sections_0_label')).toBeNull()
    expect(screen.queryByText('Add Sections')).toBeNull()
    expect(screen.queryByLabelText(/^Remove/)).toBeNull()
  })

  it('Move down puts a row after the next, and the form comes out in the order shown with its hidden fields', async () => {
    const onFinish = mount(FIXED)
    fireEvent.click(screen.getByLabelText('Move Stat cards down'))
    expect((await submitted(onFinish)).map((row) => row.id)).toEqual(['health', 'stats', 'needs'])
    expect((onFinish.mock.calls[0][0] as { sections: Array<{ label: string; visible: boolean }> }).sections.map(({ label, visible }) => [label, visible]))
      .toEqual([['Health', true], ['Stat cards', true], ['Needs you', false]])
  })

  it('Move up on the first row and Move down on the last are spent', () => {
    mount(FIXED)
    expect(screen.getByLabelText('Move Stat cards up').hasAttribute('disabled')).toBe(true)
    expect(screen.getByLabelText('Move Needs you down').hasAttribute('disabled')).toBe(true)
    expect(screen.getByLabelText('Move Health up').hasAttribute('disabled')).toBe(false)
  })

  it('a switch set on a moved row stays with it', async () => {
    const onFinish = mount(FIXED)
    fireEvent.click(screen.getAllByRole('switch')[0])
    fireEvent.click(screen.getByLabelText('Move Needs you up'))
    const rows = await submitted(onFinish) as Array<{ id: string; visible: boolean }>
    expect(rows.map(({ id, visible }) => [id, visible])).toEqual([['stats', false], ['needs', false], ['health', true]])
  })
})

describe('an ordinary list of objects is unchanged by the same schema without the entry flags', () => {
  it('keeps Add and Remove, draws every field, and has no Move', () => {
    mount({})
    expect(screen.getByText('Add section')).toBeTruthy()
    expect(screen.getAllByLabelText(/^Remove/)).toHaveLength(3)
    expect(screen.queryByLabelText(/^Move/)).toBeNull()
    expect(document.getElementById('sections_0_id')).not.toBeNull()
  })
})

describe('fixed rows that show one plain field', () => {
  const ONE: JSONSchema4 = {
    properties: { sections: { items: { properties: { id: { type: 'string' }, label: { type: 'string' }, visible: { title: 'Show', type: 'boolean' } }, type: 'object' }, title: 'Sections', type: 'array' } },
    type: 'object',
  }
  const mountOne = (entry: Record<string, unknown>) => {
    const schema = applyFieldConfig(structuredClone(ONE), { objectFields: [{ displayField: 'label', path: 'sections', ...entry }] })!
    render(<Harness onFinish={vi.fn()} schema={schema} />)
  }

  it('are not folded at three rows, with the field in each row header and no empty strip', () => {
    mountOne({ fixedRows: true, hiddenFields: ['id', 'label'] })
    expect(screen.getAllByRole('switch')).toHaveLength(3)
    expect(screen.getByText('Stat cards')).toBeTruthy()
    // no fold toggle: the row has nothing under its header
    expect(document.querySelectorAll('button[aria-expanded]')).toHaveLength(0)
    expect(document.querySelectorAll('.ant-card-body')).toHaveLength(0)
  })

  it('CONTROL: with a second visible field the rows keep their fold', () => {
    mountOne({ fixedRows: true, hiddenFields: ['id'] })
    expect(document.querySelectorAll('button[aria-expanded]')).toHaveLength(3)
  })
})
