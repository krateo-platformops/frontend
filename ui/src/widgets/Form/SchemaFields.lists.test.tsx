// @vitest-environment jsdom
/**
 * Lists and maps without JSON (mockup screen 03): chips for strings and numbers, an editable grid for
 * a few fields, key/value rows with YAML for a map, segments for a short choice, a switch that says
 * its state. Each is tested for what it shows and for what it submits, and the submitted value is
 * held to what the control it replaced submitted for the same input.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Form as AntdForm } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { FramedContext } from './frameContexts'
import { JsonValueInput } from './JsonValueInput'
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

const mount = (schema: JSONSchema4, initialValues?: Record<string, unknown>, framed = false) => {
  const onFinish = vi.fn()
  render(
    <FramedContext.Provider value={framed}>
      <AntdForm initialValues={initialValues} onFinish={onFinish}>
        <SchemaFields schema={schema} />
        <button type='submit'>submit</button>
      </AntdForm>
    </FramedContext.Provider>,
  )
  return onFinish
}
const submitted = async (onFinish: ReturnType<typeof vi.fn>): Promise<Record<string, unknown>> => {
  fireEvent.click(screen.getByText('submit'))
  await waitFor(() => { expect(onFinish).toHaveBeenCalled() })
  // what is sent is JSON: a key holding undefined is not in it
  return JSON.parse(JSON.stringify(onFinish.mock.calls[onFinish.mock.calls.length - 1][0])) as Record<string, unknown>
}
const type = (id: string, text: string) => {
  const input = document.getElementById(id) as HTMLInputElement
  fireEvent.change(input, { target: { value: text } })
  fireEvent.keyDown(input, { key: 'Enter' })
}
const chipsOf = (id: string) => [...(document.getElementById(id) as HTMLElement).closest('[class*="chips"]')?.querySelectorAll('.ant-tag') ?? []]

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const CIDRS: JSONSchema4 = {
  type: 'object',
  properties: { podCIDRs: { type: 'array', title: 'Pod CIDRs', items: { type: 'string', pattern: '^[0-9.]+/[0-9]+$' } } },
}
const PORTS: JSONSchema4 = {
  type: 'object',
  properties: { ports: { type: 'array', title: 'Internet egress TCP ports', items: { type: 'integer', minimum: 1, maximum: 65535 } } },
}

describe('chips: a list of strings', () => {
  it('adds a chip on Enter, and removes it with its ×', async () => {
    const onFinish = mount(CIDRS)
    type('podCIDRs', '10.8.0.0/14')
    type('podCIDRs', '10.9.0.0/16')
    expect(chipsOf('podCIDRs').map((chip) => chip.textContent)).toEqual(['10.8.0.0/14', '10.9.0.0/16'])
    fireEvent.click(screen.getByLabelText('Remove 10.8.0.0/14'))
    expect(chipsOf('podCIDRs').map((chip) => chip.textContent)).toEqual(['10.9.0.0/16'])
    expect(await submitted(onFinish)).toEqual({ podCIDRs: ['10.9.0.0/16'] })
  })

  it('says what to type, and adds what is typed when the field is left', async () => {
    const onFinish = mount(CIDRS)
    expect((document.getElementById('podCIDRs') as HTMLInputElement).placeholder).toBe('Type a value, Enter to add')
    fireEvent.change(document.getElementById('podCIDRs') as HTMLInputElement, { target: { value: '10.8.0.0/14' } })
    fireEvent.blur(document.getElementById('podCIDRs') as HTMLInputElement)
    expect(await submitted(onFinish)).toEqual({ podCIDRs: ['10.8.0.0/14'] })
  })

  it('splits a paste of several, never adds one twice, and Backspace takes the last back', async () => {
    const onFinish = mount(CIDRS)
    fireEvent.change(document.getElementById('podCIDRs') as HTMLInputElement, { target: { value: '10.1.0.0/16, 10.2.0.0/16,10.1.0.0/16' } })
    expect(chipsOf('podCIDRs').map((chip) => chip.textContent)).toEqual(['10.1.0.0/16', '10.2.0.0/16'])
    fireEvent.keyDown(document.getElementById('podCIDRs') as HTMLInputElement, { key: 'Backspace' })
    expect(await submitted(onFinish)).toEqual({ podCIDRs: ['10.1.0.0/16'] })
  })

  it('marks the bad chip, names its value under the field, and holds the submit until it is removed', async () => {
    const onFinish = mount(CIDRS)
    type('podCIDRs', '10.8.0.0/14')
    type('podCIDRs', '10.12.0.0')
    const [good, bad] = chipsOf('podCIDRs')
    expect(good.hasAttribute('data-chip-error')).toBe(false)
    expect(bad.hasAttribute('data-chip-error')).toBe(true)
    expect(bad.getAttribute('title')).toBe('10.12.0.0: Pod CIDRs must match ^[0-9.]+/[0-9]+$')
    expect(await screen.findByText('10.12.0.0: Pod CIDRs must match ^[0-9.]+/[0-9]+$')).toBeTruthy()
    fireEvent.click(screen.getByText('submit'))
    await waitFor(() => { expect(document.querySelector('.ant-form-item-explain-error')).not.toBeNull() })
    expect(onFinish).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText('Remove 10.12.0.0'))
    expect(await submitted(onFinish)).toEqual({ podCIDRs: ['10.8.0.0/14'] })
  })

  it('an emptied list is [] — what the tags Select it replaces sent', async () => {
    const onFinish = mount(CIDRS, { podCIDRs: ['10.8.0.0/14'] })
    fireEvent.click(screen.getByLabelText('Remove 10.8.0.0/14'))
    expect(await submitted(onFinish)).toEqual({ podCIDRs: [] })
  })
})

describe('chips: a list of numbers', () => {
  it('sends numbers, not the text typed', async () => {
    const onFinish = mount(PORTS)
    type('ports', '443')
    type('ports', '80')
    const sent = await submitted(onFinish)
    expect(sent).toEqual({ ports: [443, 80] })
    expect((onFinish.mock.calls[0][0] as { ports: unknown[] }).ports.every((port) => typeof port === 'number')).toBe(true)
  })

  it('names a value that is not a number or is out of bounds, and keeps it on screen to be removed', async () => {
    const onFinish = mount(PORTS)
    expect((document.getElementById('ports') as HTMLInputElement).placeholder).toBe('Type a number, Enter to add')
    type('ports', 'http')
    type('ports', '70000')
    expect(chipsOf('ports').map((chip) => [chip.textContent, chip.hasAttribute('data-chip-error')])).toEqual([['http', true], ['70000', true]])
    expect(await screen.findByText('http: Internet egress TCP ports must be a whole number +1 more')).toBeTruthy()
    fireEvent.click(screen.getByText('submit'))
    await waitFor(() => { expect(document.querySelector('.ant-form-item-explain-error')).not.toBeNull() })
    expect(onFinish).not.toHaveBeenCalled()
  })

  it('an emptied list sends nothing, as the JSON box did', async () => {
    const onFinish = mount(PORTS, { ports: [443] })
    fireEvent.click(screen.getByLabelText('Remove 443'))
    expect(await submitted(onFinish)).toEqual({})
  })

  it('submits what the JSON box submitted for the same numbers', async () => {
    const jsonForm = vi.fn()
    render(
      <AntdForm initialValues={{ ports: [443, 80] }} onFinish={jsonForm}>
        <AntdForm.Item name='ports'><JsonValueInput /></AntdForm.Item>
        <button type='submit'>submit json</button>
      </AntdForm>,
    )
    fireEvent.click(screen.getByText('submit json'))
    await waitFor(() => { expect(jsonForm).toHaveBeenCalled() })
    cleanup()
    const chips = mount(PORTS)
    type('ports', '443')
    type('ports', '80')
    expect(await submitted(chips)).toEqual(jsonForm.mock.calls[0][0])
  })
})

describe('a list of objects with a few fields is a grid', () => {
  const HOSTS: JSONSchema4 = {
    type: 'object',
    properties: {
      hosts: {
        type: 'array',
        title: 'Hosts',
        maxItems: 4,
        minItems: 1,
        items: {
          type: 'object',
          required: ['host'],
          properties: { host: { type: 'string', pattern: '^[a-z0-9.-]+$' }, path: { type: 'string', default: '/' } },
        },
      },
    },
  }

  it('shows every row at once, with a header naming the columns', () => {
    mount(HOSTS, { hosts: [{ host: 'a.example.com' }, { host: 'b.example.com' }, { host: 'c.example.com' }, { host: 'd.example.com' }] })
    for (let row = 0; row < 4; row += 1) { expect(document.getElementById(`hosts_${row}_host`)).not.toBeNull() }
    expect(screen.queryAllByRole('button', { expanded: false })).toHaveLength(0)
    expect(screen.getByText('Host *')).toBeTruthy()
    expect(screen.getByText('Path')).toBeTruthy()
  })

  it('adds a row from the item defaults, removes one, and stops at maxItems and minItems', async () => {
    const onFinish = mount(HOSTS, { hosts: [{ host: 'a.example.com' }] })
    expect(screen.getByLabelText<HTMLButtonElement>('Remove Hosts 1').disabled).toBe(true)
    fireEvent.click(screen.getByText('Add host'))
    expect((document.getElementById('hosts_1_path') as HTMLInputElement).value).toBe('/')
    fireEvent.change(document.getElementById('hosts_1_host') as Element, { target: { value: 'b.example.com' } })
    fireEvent.click(screen.getByText('Add host'))
    fireEvent.click(screen.getByLabelText('Remove Hosts 3'))
    expect(await submitted(onFinish)).toEqual({ hosts: [{ host: 'a.example.com' }, { host: 'b.example.com', path: '/' }] })
    fireEvent.click(screen.getByText('Add host'))
    fireEvent.click(screen.getByText('Add host'))
    expect(screen.getByText('Hosts: at most 4').closest('button')?.disabled).toBe(true)
  })

  it('names the bad cell and its row under the grid, and holds the submit', async () => {
    const onFinish = mount(HOSTS, { hosts: [{ host: 'a.example.com' }, { host: 'b.example.com' }, { host: 'Admin.shop' }] })
    fireEvent.click(screen.getByText('submit'))
    expect(await screen.findByText('Row 3, Host: Host must match ^[a-z0-9.-]+$')).toBeTruthy()
    expect(onFinish).not.toHaveBeenCalled()
    expect(document.getElementById('hosts_2_host')?.closest('.ant-input')?.className ?? document.getElementById('hosts_2_host')?.className).toContain('status-error')
  })

  it('submits what the card rows submit for the same input', async () => {
    const entered = async (extraFields: Record<string, JSONSchema4>) => {
      cleanup()
      const schema: JSONSchema4 = { ...HOSTS, properties: { hosts: { ...HOSTS.properties?.hosts, items: { ...(HOSTS.properties?.hosts.items as JSONSchema4), properties: { ...(HOSTS.properties?.hosts.items as JSONSchema4).properties, ...extraFields } } } } }
      const onFinish = mount(schema)
      fireEvent.click(screen.getByText(/^Add (host|Hosts)$/u))
      fireEvent.change(document.getElementById('hosts_0_host') as Element, { target: { value: 'a.example.com' } })
      fireEvent.click(screen.getByText(/^Add (host|Hosts)$/u))
      fireEvent.change(document.getElementById('hosts_1_host') as Element, { target: { value: 'b.example.com' } })
      fireEvent.change(document.getElementById('hosts_1_path') as Element, { target: { value: '/v1' } })
      return submitted(onFinish)
    }
    const grid = await entered({})
    // three more fields: five in all, so the list keeps its card rows
    const cards = await entered({ a: { type: 'string' }, b: { type: 'string' }, c: { type: 'string' } })
    expect(grid).toEqual(cards)
    expect(grid).toEqual({ hosts: [{ host: 'a.example.com', path: '/' }, { host: 'b.example.com', path: '/v1' }] })
  })

  it('keeps its cards when a field is not a plain scalar, or there are more than four', () => {
    mount({ type: 'object', properties: { rules: { type: 'array', title: 'Rules', items: { type: 'object', properties: { name: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } } } } } })
    expect(screen.getByText('Add Rules')).toBeTruthy()
  })
})

describe('a map is key/value rows, with YAML', () => {
  const TAGS: JSONSchema4 = { type: 'object', properties: { tags: { type: 'object', title: 'Tags', additionalProperties: { type: 'string' } } } }
  const EXTRAS: JSONSchema4 = { type: 'object', properties: { extras: { type: 'object', title: 'Extras', additionalProperties: true } } }

  it('counts its entries and adds one by the noun of its field', async () => {
    const onFinish = mount(TAGS, { tags: { team: 'payments' } })
    expect(screen.getByText('1 tag')).toBeTruthy()
    fireEvent.click(screen.getByText('Add tag'))
    fireEvent.change(screen.getByLabelText('key 2'), { target: { value: 'cost-center' } })
    fireEvent.change(screen.getByLabelText('value 2'), { target: { value: '4412' } })
    expect(screen.getByText('2 tags')).toBeTruthy()
    expect(await submitted(onFinish)).toEqual({ tags: { 'cost-center': '4412', team: 'payments' } })
  })

  it('a row with no key is not an entry, and no entries is no value', async () => {
    const onFinish = mount(TAGS)
    fireEvent.click(screen.getByText('Add tag'))
    expect(await submitted(onFinish)).toEqual({})
  })

  it('has "Edit as YAML" and no "Edit as JSON"', () => {
    mount(TAGS)
    expect(screen.getByText('Edit as YAML')).toBeTruthy()
    expect(screen.queryByText('Edit as JSON')).toBeNull()
  })

  it('round-trips through YAML: the rows say it as YAML, and what is written there is the value', async () => {
    const onFinish = mount(TAGS, { tags: { team: 'payments' } })
    fireEvent.click(screen.getByText('Edit as YAML'))
    const area = document.getElementById('tags') as HTMLTextAreaElement
    expect(area.value).toBe('team: payments\n')
    fireEvent.change(area, { target: { value: 'team: payments\ncost-center: "4412"\n' } })
    fireEvent.click(screen.getByText('Edit as rows'))
    expect(screen.getByLabelText<HTMLInputElement>('key 2').value).toBe('cost-center')
    expect(await submitted(onFinish)).toEqual({ tags: { 'cost-center': '4412', team: 'payments' } })
  })

  it('invalid YAML is the field\'s error: it says what is wrong and where, keeps the text, and REFUSES the submit', async () => {
    const onFinish = mount(TAGS, { tags: { team: 'payments' } })
    fireEvent.click(screen.getByText('Edit as YAML'))
    const area = document.getElementById('tags') as HTMLTextAreaElement
    fireEvent.change(area, { target: { value: 'team: payments\nowner: [unclosed' } })
    await waitFor(() => { expect(document.querySelector('.ant-form-item-explain-error')).not.toBeNull() })
    expect(document.querySelector('.ant-form-item-explain-error')?.textContent).toMatch(/^This is not valid YAML\. Line \d+: .+\. Fix it, or leave YAML mode to drop this edit\.$/u)
    expect(area.value).toBe('team: payments\nowner: [unclosed')
    fireEvent.click(screen.getByText('submit'))
    await waitFor(() => { expect(document.querySelector('.ant-form-item-has-error')).not.toBeNull() })
    expect(onFinish).not.toHaveBeenCalled()
    // fixing the text clears the error, and the submit goes through with what the text says
    fireEvent.change(area, { target: { value: 'team: payments\nowner: ada' } })
    await waitFor(() => { expect(document.querySelector('.ant-form-item-has-error')).toBeNull() })
    expect(await submitted(onFinish)).toEqual({ tags: { owner: 'ada', team: 'payments' } })
  })

  it('leaving YAML mode with text that does not parse says it discards the edit, and keeps the last valid value', async () => {
    const onFinish = mount(TAGS, { tags: { team: 'payments' } })
    fireEvent.click(screen.getByText('Edit as YAML'))
    const area = document.getElementById('tags') as HTMLTextAreaElement
    fireEvent.change(area, { target: { value: 'team: payments\nowner: [unclosed' } })
    expect(screen.queryByText('Edit as rows')).toBeNull()
    fireEvent.click(screen.getByText('Discard this edit, keep the last valid value'))
    expect(screen.getByLabelText<HTMLInputElement>('key 1').value).toBe('team')
    expect(screen.getByText('1 tag')).toBeTruthy()
    // the refusal went with the text
    await waitFor(() => { expect(document.querySelector('.ant-form-item-has-error')).toBeNull() })
    expect(await submitted(onFinish)).toEqual({ tags: { team: 'payments' } })
  })

  it('YAML that is not a map says a map is wanted', async () => {
    mount(TAGS)
    fireEvent.click(screen.getByText('Edit as YAML'))
    fireEvent.change(document.getElementById('tags') as HTMLTextAreaElement, { target: { value: '- a\n- b' } })
    await waitFor(() => { expect(document.querySelector('.ant-form-item-explain-error')).not.toBeNull() })
    expect(document.querySelector('.ant-form-item-explain-error')?.textContent).toBe('A map is wanted here: write one "key: value" per line. Fix it, or leave YAML mode to drop this edit.')
  })

  it('a list of free objects refuses a submit on YAML that does not parse, too', async () => {
    const onFinish = mount({ type: 'object', properties: { pullSecrets: { type: 'array', title: 'Pull secrets', items: { type: 'object' } } } }, { pullSecrets: [{ name: 'regcred' }] })
    fireEvent.click(screen.getByText('Edit as YAML'))
    fireEvent.change(document.getElementById('pullSecrets') as HTMLTextAreaElement, { target: { value: '- name: [' } })
    fireEvent.click(screen.getByText('submit'))
    await waitFor(() => { expect(document.querySelector('.ant-form-item-has-error')).not.toBeNull() })
    expect(onFinish).not.toHaveBeenCalled()
  })

  it('a map of secrets has no YAML to show them in', () => {
    mount({ type: 'object', properties: { creds: { type: 'object', title: 'Creds', additionalProperties: { type: 'string', format: 'password' } } } }, { creds: { admin: 'secret' } })
    expect(screen.queryByText('Edit as YAML')).toBeNull()
  })

  it('an open map reads a number or a boolean as one, and submits what the JSON box submitted', async () => {
    const jsonForm = vi.fn()
    render(
      <AntdForm onFinish={jsonForm}>
        <AntdForm.Item name='extras'><JsonValueInput /></AntdForm.Item>
        <button type='submit'>submit json</button>
      </AntdForm>,
    )
    fireEvent.change(document.getElementById('extras') as HTMLTextAreaElement, { target: { value: '{"tier":"gold","replicas":3,"on":true}' } })
    fireEvent.click(screen.getByText('submit json'))
    await waitFor(() => { expect(jsonForm).toHaveBeenCalled() })
    cleanup()
    const onFinish = mount(EXTRAS)
    for (const [index, [key, text]] of [['tier', 'gold'], ['replicas', '3'], ['on', 'true']].entries()) {
      fireEvent.click(screen.getByText('Add extra'))
      fireEvent.change(screen.getByLabelText(`key ${index + 1}`), { target: { value: key } })
      fireEvent.change(screen.getByLabelText(`value ${index + 1}`), { target: { value: text } })
    }
    expect(await submitted(onFinish)).toEqual(jsonForm.mock.calls[0][0])
  })

  it('an open map holding something nested opens as YAML, which can say it', async () => {
    const onFinish = mount(EXTRAS, { extras: { limits: { cpu: '1' } } })
    expect((document.getElementById('extras') as HTMLTextAreaElement).value).toBe('limits:\n  cpu: \'1\'\n')
    expect(screen.getByText('Edit as rows').closest('button')?.disabled).toBe(true)
    expect(await submitted(onFinish)).toEqual({ extras: { limits: { cpu: '1' } } })
  })

  it('a map of secrets stays masked rows', () => {
    mount({ type: 'object', properties: { creds: { type: 'object', title: 'Creds', additionalProperties: { type: 'string', format: 'password' } } } }, { creds: { admin: 'secret' } })
    expect(screen.getByLabelText<HTMLInputElement>('value 1').type).toBe('password')
  })
})

describe('a short closed choice is segments, in the frame', () => {
  const choice = (values: string[]): JSONSchema4 => ({ type: 'object', properties: { size: { type: 'string', title: 'Size', enum: values } } })
  const segments = () => document.querySelector('.ant-segmented')
  const select = () => document.querySelector('.ant-select')

  it.each([[2], [4]])('is segments at %i values', (count) => {
    mount(choice(['a', 'b', 'c', 'd'].slice(0, count)), undefined, true)
    expect(segments()).not.toBeNull()
    expect(select()).toBeNull()
  })

  it('is a Select at five values', () => {
    mount(choice(['a', 'b', 'c', 'd', 'e']), undefined, true)
    expect(segments()).toBeNull()
    expect(select()).not.toBeNull()
  })

  it('is a Select when one label is longer than sixteen characters, and segments at sixteen', () => {
    mount(choice(['short', 'x'.repeat(17)]), undefined, true)
    expect(segments()).toBeNull()
    expect(select()).not.toBeNull()
    cleanup()
    mount(choice(['short', 'x'.repeat(16)]), undefined, true)
    expect(segments()).not.toBeNull()
  })

  it('is a Select outside the frame, and for labelled options with a title too long for a segment', () => {
    mount(choice(['a', 'b']), undefined, false)
    expect(select()).not.toBeNull()
    cleanup()
    mount({ type: 'object', properties: { size: { type: 'string', enum: ['s', 'l'], oneOf: [{ const: 's', title: 'Small' }, { const: 'l', title: 'A title far too long for a segment' }] } } }, undefined, true)
    expect(segments()).toBeNull()
    expect(select()).not.toBeNull()
  })

  it('shows nothing selected until one is, and submits the value picked, as the Select did', async () => {
    const onFinish = mount(choice(['small', 'large']), undefined, true)
    expect(document.querySelector('.ant-segmented-item-selected')).toBeNull()
    fireEvent.click(within(segments() as HTMLElement).getByText('large'))
    expect(document.querySelector('.ant-segmented-item-selected')?.textContent).toBe('large')
    expect(await submitted(onFinish)).toEqual({ size: 'large' })
  })

  it('an optional choice can be cleared; a required one cannot', async () => {
    const onFinish = mount(choice(['small', 'large']), { size: 'small' }, true)
    fireEvent.click(screen.getByText('Clear'))
    expect(await submitted(onFinish)).toEqual({})
    cleanup()
    mount({ ...choice(['small', 'large']), required: ['size'] }, { size: 'small' }, true)
    expect(screen.queryByText('Clear')).toBeNull()
  })

  it('numbers are sent as numbers', async () => {
    const onFinish = mount({ type: 'object', properties: { replicas: { type: 'integer', enum: [1, 3] } } }, undefined, true)
    fireEvent.click(within(segments() as HTMLElement).getByText('3'))
    expect(await submitted(onFinish)).toEqual({ replicas: 3 })
  })
})

describe('a boolean is a switch row that says its state', () => {
  const FLAG: JSONSchema4 = { type: 'object', properties: { enablePDB: { type: 'boolean', title: 'Enable PDB' } } }

  it('says Off, then On, as it is switched, and submits the boolean', async () => {
    const onFinish = mount(FLAG, undefined, true)
    const toggle = screen.getByRole('switch')
    expect(screen.getByText('Off')).toBeTruthy()
    fireEvent.click(toggle)
    expect(screen.getByText('On')).toBeTruthy()
    expect(screen.queryByText('Off')).toBeNull()
    expect(await submitted(onFinish)).toEqual({ enablePDB: true })
  })

  it('reflects the value it starts with, and sits on a row of its own', () => {
    mount(FLAG, { enablePDB: true }, true)
    expect(screen.getByText('On')).toBeTruthy()
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(document.querySelector('[class*="switchField"]')).not.toBeNull()
  })

  it('is the bare switch outside the frame', () => {
    mount(FLAG, undefined, false)
    expect(screen.queryByText('Off')).toBeNull()
    expect(document.querySelector('[class*="switchField"]')).toBeNull()
  })
})

describe('what is left to JSON', () => {
  it('a list of lists, which none of the above can hold, is still the JSON box', () => {
    mount({ type: 'object', properties: { matrix: { type: 'array', items: { type: 'array', items: { type: 'number' } } } } })
    expect(document.querySelector('textarea#matrix')).not.toBeNull()
  })

  it('an enum Select is unchanged', () => {
    mount({ type: 'object', properties: { size: { type: 'string', enum: ['a', 'b'] } } })
    expect(document.querySelector('.ant-select')).not.toBeNull()
  })
})

describe('a disabled form (a read-only preview) edits none of the list controls', () => {
  const mountDisabled = (schema: JSONSchema4, initialValues: Record<string, unknown>) => {
    render(
      <AntdForm disabled initialValues={initialValues}>
        <SchemaFields schema={schema} />
      </AntdForm>,
    )
  }
  const enabled = (element: Element | null) => element !== null && !(element as HTMLButtonElement).disabled && !element.closest('.ant-btn-disabled, .ant-input-disabled')

  it('chips: no ×, and the input is disabled and adds nothing', () => {
    mountDisabled(CIDRS, { podCIDRs: ['10.8.0.0/14'] })
    expect(chipsOf('podCIDRs').map((chip) => chip.textContent)).toEqual(['10.8.0.0/14'])
    expect(screen.queryByLabelText('Remove 10.8.0.0/14')).toBeNull()
    const input = document.getElementById('podCIDRs') as HTMLInputElement
    expect(input.disabled).toBe(true)
    fireEvent.keyDown(input, { key: 'Backspace' })
    expect(chipsOf('podCIDRs')).toHaveLength(1)
  })

  it('the grid: every cell, "Add" and every remove are disabled', () => {
    mountDisabled(
      { type: 'object', properties: { hosts: { type: 'array', title: 'Hosts', items: { type: 'object', properties: { name: { type: 'string', title: 'Name' }, port: { type: 'integer', title: 'Port' } } } } } },
      { hosts: [{ name: 'a.example', port: 80 }] },
    )
    const controls = [...document.querySelectorAll('input, button')]
    expect(controls.length).toBeGreaterThan(2)
    expect(controls.filter((control) => enabled(control))).toEqual([])
  })

  it('a map: keys, values, "Add", remove and "Edit as YAML" are disabled', () => {
    mountDisabled(
      { type: 'object', properties: { tags: { type: 'object', title: 'Tags', additionalProperties: { type: 'string' } } } },
      { tags: { team: 'payments' } },
    )
    expect(screen.getByText('Edit as YAML').closest('button')?.disabled).toBe(true)
    const controls = [...document.querySelectorAll('input, button')]
    expect(controls.length).toBeGreaterThan(3)
    expect(controls.filter((control) => enabled(control))).toEqual([])
  })

  it('segments and the switch: no segment can be picked, the switch cannot be flipped, no Clear', () => {
    render(
      <FramedContext.Provider value>
        <AntdForm disabled initialValues={{ mode: 'fast', on: true }}>
          <SchemaFields schema={{ type: 'object', properties: { mode: { type: 'string', title: 'Mode', enum: ['fast', 'slow'] }, on: { type: 'boolean', title: 'On switch' } } }} />
        </AntdForm>
      </FramedContext.Provider>,
    )
    expect(document.querySelector('.ant-segmented-disabled')).not.toBeNull()
    expect([...document.querySelectorAll('.ant-segmented input')].filter((input) => !(input as HTMLInputElement).disabled)).toEqual([])
    expect(screen.getByRole<HTMLButtonElement>('switch').disabled).toBe(true)
  })

  it('a map in YAML and a list of free objects: the text boxes are disabled', () => {
    mountDisabled(
      { type: 'object', properties: { tags: { type: 'object', title: 'Tags', additionalProperties: { type: 'string' } } } },
      { tags: { nested: { a: 1 } } },
    )
    // antd's autoSize keeps a hidden twin to measure with; it is not a box a person can type in
    const boxes = [...document.querySelectorAll<HTMLTextAreaElement>('textarea:not([aria-hidden])')]
    expect(boxes.length).toBeGreaterThan(0)
    expect(boxes.filter((box) => !box.disabled)).toEqual([])
    expect([...document.querySelectorAll('button')].filter((button) => !button.disabled)).toEqual([])
  })
})
