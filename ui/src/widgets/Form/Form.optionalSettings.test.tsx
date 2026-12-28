// @vitest-environment jsdom
/**
 * Optional settings that don't hide what's sent (mockup screen 02): an optional group folds away, but
 * the folded row says what each setting is set to, a changed value stays in it, marked, a group whose
 * required field is owed only once it is used says so, a nested object is a small heading, and the
 * action bar counts the settings changed from their defaults.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, info: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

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
  window.HTMLElement.prototype.scrollIntoView = noop
})
afterEach(cleanup)

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the section and field order */
const SCHEMA = {
  type: 'object',
  required: ['name'],
  properties: {
    name: { type: 'string' },
    database: {
      type: 'object',
      title: 'Database',
      required: ['dbName'],
      properties: {
        dbName: { type: 'string', title: 'Name', default: 'app' },
        owner: { type: 'string', title: 'Owner' },
        encoding: { type: 'string', title: 'Encoding', default: 'UTF8' },
      },
    },
    storage: {
      type: 'object',
      title: 'Storage',
      required: ['size'],
      properties: {
        size: { type: 'string', title: 'Size' },
        storageClass: { type: 'string', title: 'Storage class' },
        resize: { type: 'boolean', title: 'Resize in use volumes', default: true },
      },
    },
    resources: {
      type: 'object',
      title: 'Resources',
      properties: {
        requests: { type: 'object', title: 'Requests', properties: { cpu: { type: 'string', title: 'CPU' }, memory: { type: 'string', title: 'Memory' } } },
        limits: { type: 'object', title: 'Limits', properties: { cpu: { type: 'string', title: 'CPU', default: '500m' }, memory: { type: 'string', title: 'Memory', default: '512Mi' } } },
      },
    },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const open = (extra: Partial<FormWidgetData> = {}) => render(
  <Form
    resourcesRefs={{ items: [] }}
    uid='u'
    widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, schema: SCHEMA, submitActionId: 'submit', ...extra }}
  />,
)
const card = (id: string) => document.querySelector<HTMLElement>(`[data-form-section="${id}"]`) as HTMLElement
const fold = (id: string) => card(id).querySelector<HTMLElement>('[class*="optionalFold"]') as HTMLElement
const chips = (id: string) => [...fold(id).querySelectorAll('[class*="foldChips"] .ant-tag')].map((chip) => chip.textContent)
const status = () => document.querySelector('[data-form-attention]') as HTMLElement

describe('the folded row of optional settings', () => {
  it('says how many settings it holds and what each is set to, defaults included', () => {
    open()
    expect(fold('database').textContent).toContain('2 optional settings')
    expect(chips('database')).toEqual(['Owner: not set', 'Encoding: UTF8'])
    expect(chips('storage')).toEqual(['Storage class: not set', 'Resize in use volumes: On'])
  })

  it('still mounts the folded fields, so they validate and submit like an open field', () => {
    open()
    expect(document.querySelector<HTMLElement>('[id$="__database_owner"]')).toBeTruthy()
    expect(document.querySelector<HTMLElement>('[id$="__database_encoding"]')).toBeTruthy()
  })

  it('keeps a value the person set in the row, and marks it changed when it is not the default', async () => {
    open()
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__database_encoding"]') as HTMLInputElement, { target: { value: 'LATIN1' } })
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__database_owner"]') as HTMLInputElement, { target: { value: 'orders' } })
    await waitFor(() => { expect(chips('database')).toEqual(['Owner: orders', 'Encoding: LATIN1 · changed']) })
    const changed = [...fold('database').querySelectorAll('[class*="foldChipChanged"]')].map((chip) => chip.textContent)
    expect(changed).toEqual(['Encoding: LATIN1 · changed'])
  })

  it('says a switch changed from its default, and what the default was', async () => {
    open()
    fireEvent.click(document.querySelector<HTMLElement>('[id$="__storage_resize"]') as HTMLElement)
    await waitFor(() => { expect(chips('storage')).toContain('Resize in use volumes: Off · changed') })
    expect(within(card('storage')).getByText('Changed · default On')).toBeTruthy()
  })

  it('draws the switch, says the chip and the tag, and sends the Review row from one value: a boolean changed away from a default of true', async () => {
    open({ initialValues: { name: 'orders-db', storage: { resize: true, size: '20Gi' } }, reviewBeforeSubmit: true })
    const toggle = document.querySelector<HTMLElement>('[id$="__storage_resize"]') as HTMLElement
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(toggle)
    await waitFor(() => { expect(chips('storage')).toContain('Resize in use volumes: Off · changed') })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(toggle.className).not.toContain('ant-switch-checked')
    expect(within(card('storage')).getByText('Changed · default On')).toBeTruthy()
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    const row = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('[class*="reviewRow"]')].find((each) => each.textContent?.includes('Resize in use volumes'))
      expect(found).toBeTruthy()
      return found as HTMLElement
    })
    expect(row.textContent).toContain('Off')
    expect(row.getAttribute('data-default')).toBeNull()
  })

  it('does not fold a group whose fields are all optional', () => {
    open()
    expect(card('resources').querySelector('[class*="optionalFold"]')).toBeNull()
  })
})

describe('a group whose required field is owed only once the group is used', () => {
  it('is tagged "Required if you use this group", beside its heading', () => {
    open()
    expect(within(card('database')).getByText('Required if you use this group')).toBeTruthy()
    expect(within(card('storage')).getByText('Required if you use this group')).toBeTruthy()
    expect(within(card('resources')).queryByText('Required if you use this group')).toBeNull()
  })

  it('is not tagged when the group itself is required', () => {
    open({ schema: { ...SCHEMA, required: ['name', 'database'] } })
    expect(within(card('database')).queryByText('Required if you use this group')).toBeNull()
    expect(within(card('storage')).getByText('Required if you use this group')).toBeTruthy()
  })
})

describe('a nested object', () => {
  it('is a small heading over its fields, not a rail and an indent', () => {
    open()
    const headings = [...card('resources').querySelectorAll('h5')].map((heading) => heading.textContent)
    expect(headings).toEqual(['Requests', 'Limits'])
    expect(card('resources').querySelector('[class*="groupBody"]')).toBeNull()
  })

  it('pairs short sibling fields on a row, CPU beside memory', () => {
    open({ fieldLayout: [{ fields: ['resources.requests.cpu', 'resources.requests.memory'] }] })
    const row = card('resources').querySelector('[class*="pairRow"]') as HTMLElement
    expect([...row.querySelectorAll('input')].map((input) => input.id.replace(/^.*?__/, ''))).toEqual(['resources_requests_cpu', 'resources_requests_memory'])
  })
})

describe('a value that is the default', () => {
  it('says "default" inside a text input while the input holds it, and not once it is changed', async () => {
    open()
    const limit = document.querySelector<HTMLElement>('[id$="__resources_limits_cpu"]') as HTMLInputElement
    expect(limit.closest('[class*="ant-input-affix-wrapper"]')?.textContent).toBe('default')
    fireEvent.change(limit, { target: { value: '1' } })
    await waitFor(() => { expect(limit.closest('[class*="ant-input-affix-wrapper"]')?.textContent).toBe('') })
    expect(within(card('resources')).getByText('Changed · default 500m')).toBeTruthy()
  })

  it('keeps the same input while the mark comes and goes, so typing is not interrupted', () => {
    open()
    const limit = document.querySelector<HTMLElement>('[id$="__resources_limits_cpu"]') as HTMLInputElement
    fireEvent.change(limit, { target: { value: '1' } })
    expect(document.querySelector<HTMLElement>('[id$="__resources_limits_cpu"]')).toBe(limit)
  })

  it('marks nothing on a field with no default', () => {
    open()
    expect(document.querySelector<HTMLElement>('[id$="__resources_requests_cpu"]')?.closest('[class*="ant-input-affix-wrapper"]')).toBeNull()
  })
})

describe('the action bar', () => {
  it('says every required field is filled, and how many settings were changed from their defaults', async () => {
    open({ initialValues: { name: 'orders-db', storage: { resize: true, size: '20Gi' } } })
    await waitFor(() => { expect(status().textContent).toContain('All required fields filled') })
    expect(status().textContent).not.toContain('changed from')
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__database_encoding"]') as HTMLInputElement, { target: { value: 'LATIN1' } })
    fireEvent.click(document.querySelector<HTMLElement>('[id$="__storage_resize"]') as HTMLElement)
    await waitFor(() => { expect(status().textContent).toContain('2 settings changed from their defaults') })
  })

  it('keeps the separator with the first part, so a wrapped second part never starts with it', async () => {
    open({ initialValues: { name: 'orders-db', storage: { resize: true, size: '20Gi' } } })
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__database_encoding"]') as HTMLInputElement, { target: { value: 'LATIN1' } })
    await waitFor(() => { expect(status().textContent).toContain('changed from') })
    const changed = status().querySelector('[class*="changedStatus"]') as HTMLElement
    expect(changed.textContent?.startsWith('·')).toBe(false)
    expect((changed.previousElementSibling as HTMLElement).textContent).toMatch(/·$/)
  })

  it('says one setting, in the singular', async () => {
    open({ initialValues: { name: 'orders-db' } })
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__database_encoding"]') as HTMLInputElement, { target: { value: 'LATIN1' } })
    await waitFor(() => { expect(status().textContent).toContain('1 setting changed from its default') })
  })

  it('counts a change back to the default as no change', async () => {
    open({ initialValues: { name: 'orders-db' } })
    const encoding = document.querySelector<HTMLElement>('[id$="__database_encoding"]') as HTMLInputElement
    fireEvent.change(encoding, { target: { value: 'LATIN1' } })
    await waitFor(() => { expect(status().textContent).toContain('changed from') })
    fireEvent.change(encoding, { target: { value: 'UTF8' } })
    await waitFor(() => { expect(status().textContent).not.toContain('changed from') })
  })

  it('names a required field still left rather than claiming all are filled', () => {
    open()
    expect(status().textContent).toMatch(/required fields? left/)
    expect(status().textContent).not.toContain('All required fields filled')
    expect(screen.queryByText('All required fields filled')).toBeNull()
  })
})
