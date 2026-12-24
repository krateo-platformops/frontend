// @vitest-environment jsdom
/**
 * A save refused with a 422 Invalid that carries `details.causes` is shown on the form's fields
 * (the "Form Field Errors" mockup, frames 1-4). The Form hands `handleAction` an `onRefused`
 * callback; the dispatcher calls it with the causes of a 422 (hooks/useHandleActions.fieldErrors.test.ts
 * pins when), and the Form answers true when it took the refusal over, false when it did not.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import type { RefusalCause } from '../../hooks/refusalCauses'

import Form, { type FormWidgetData } from './Form'

const state = vi.hoisted(() => ({
  answered: [] as boolean[],
  causes: [] as unknown[],
  notifyError: null as unknown as Mock,
}))

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({
    handleAction: (...args: unknown[]) => {
      const onRefused = args[8] as ((causes: unknown[]) => boolean) | undefined
      state.answered.push(onRefused ? onRefused(state.causes) : false)
      return Promise.resolve()
    },
    isActionLoading: false,
  }),
}))
vi.mock('antd/es/app/useApp', async () => {
  const { vi: hoistedVi } = await import('vitest')
  state.notifyError = hoistedVi.fn()
  return { default: () => ({ message: {}, modal: {}, notification: { error: state.notifyError, info: hoistedVi.fn(), success: hoistedVi.fn() } }) }
})
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
  window.HTMLElement.prototype.scrollIntoView = noop
})
beforeEach(() => {
  state.answered = []
  state.causes = []
  state.notifyError.mockClear()
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the section and field order */
const SCHEMA = {
  type: 'object',
  required: ['image', 'replicas'],
  properties: {
    name: { title: 'Name', type: 'string' },
    namespace: { title: 'Namespace', type: 'string' },
    image: { title: 'Image', type: 'string' },
    replicas: { title: 'Replicas', type: 'integer' },
    ports: { title: 'Ports', type: 'array', items: { type: 'object', properties: { port: { title: 'Port', type: 'integer' } } } },
    nodePort: { title: 'Node port', type: 'integer' },
    networking: {
      title: 'Networking',
      type: 'object',
      properties: {
        hostname: { title: 'Hostname', type: 'string' },
        routes: { title: 'Routes', type: 'array', items: { type: 'object', properties: { path: { title: 'Path', type: 'string' } } } },
      },
    },
    storage: { title: 'Storage', type: 'object', properties: { size: { title: 'Size', type: 'string' } } },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  // nodePort is shown only while `exposed` is on, and it is off: the field is hidden.
  displayingDependencies: [{ dependsOn: { conditionType: 'value', name: 'replicas', value: { stringValue: '99', type: 'string' } }, name: 'nodePort' }],
  initialValues: { image: 'nginx', name: 'web', namespace: 'team', networking: { routes: [{ path: '/a' }, { path: '/b' }] }, ports: [{ port: 70000 }, { port: 80 }], replicas: 1 },
  schema: SCHEMA,
  submitActionId: 'submit',
  ...extra,
})

const cause = (field: string, message = 'Required value', reason = 'FieldValueRequired'): RefusalCause => ({ field, message, reason })

const refuse = async (causes: RefusalCause[], data: FormWidgetData = widgetData()) => {
  state.causes = causes
  render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
  fireEvent.submit(document.querySelector('form') as HTMLFormElement)
  await waitFor(() => { expect(state.answered).toHaveLength(1) })
}
const alertEl = () => document.querySelector<HTMLElement>('[data-form-refusal]')
const itemOf = (label: string) => screen.getAllByText(label, { selector: '[class*="fieldName"]' })[0].closest('.ant-form-item') as HTMLElement
const errorsOf = (el: HTMLElement) => [...el.querySelectorAll('.ant-form-item-explain-error')].map((node) => node.textContent)
// The messages are put on the fields by an effect after the Alert is drawn, so a field's error is waited for.
const errorShown = (label: string, messages: string[]) => waitFor(() => { expect(errorsOf(itemOf(label))).toEqual(messages) })
const dots = () => [...document.querySelectorAll('nav [data-section-error]')].map((dot) => dot.closest('button')?.firstElementChild?.textContent?.trim())

describe('frame 1: matched causes', () => {
  it('marks the field with the error state, the message, and a red rail', async () => {
    await refuse([cause('spec.image'), cause('spec.replicas', 'Invalid value: 0: must be greater than or equal to 1', 'FieldValueInvalid')])
    expect(state.answered).toEqual([true])
    await errorShown('Image', ['Required'])
    await errorShown('Replicas', ['Must be greater than or equal to 1'])
    expect(itemOf('Image').className).toContain('ant-form-item-has-error')
    expect(errorsOf(itemOf('Name'))).toEqual([])
  })

  it('shows "N fields need attention" with a link per field and its path as sent', async () => {
    await refuse([cause('spec.image'), cause('spec.replicas'), cause('spec.networking.hostname', 'Invalid value: "A_B": a lowercase RFC 1123 subdomain must consist of lower case alphanumeric characters', 'FieldValueInvalid')])
    const alert = alertEl() as HTMLElement
    expect(within(alert).getByText('3 fields need attention')).toBeTruthy()
    expect(within(alert).getByRole('link', { name: 'Image' })).toBeTruthy()
    // The apiserver's path is shown as sent, one click away under Details.
    fireEvent.click(within(alert).getByText('Details'))
    expect(within(alert).getByText('spec.image')).toBeTruthy()
    expect(within(alert).getByRole('link', { name: 'Hostname' })).toBeTruthy()
  })

  it('keeps the path as sent out of the alert text until Details is opened', async () => {
    await refuse([cause('spec.image')])
    const alert = alertEl() as HTMLElement
    expect(within(alert).queryByText('spec.image')).toBeNull()
    fireEvent.click(within(alert).getByText('Details'))
    expect(within(alert).getByText('spec.image')).toBeTruthy()
  })

  it('counts the refused values in the action bar, as the sections do', async () => {
    await refuse([cause('spec.image'), cause('spec.networking.hostname')])
    await waitFor(() => { expect(document.querySelector('[data-form-attention]')?.textContent).toContain('The cluster refused 2 values') })
    expect([...document.querySelectorAll('nav [data-section-error]')].map((badge) => badge.textContent)).toEqual(['1 error', '1 error'])
  })

  it('says "1 field needs attention" for one', async () => {
    await refuse([cause('spec.image')])
    expect(within(alertEl() as HTMLElement).getByText('1 field needs attention')).toBeTruthy()
  })

  it('puts an error badge on the section nav entry of each section holding a bad field, and none elsewhere', async () => {
    await refuse([cause('spec.image'), cause('spec.networking.hostname')])
    await waitFor(() => { expect(dots()).toEqual(['General', 'Networking']) })
    expect([...document.querySelectorAll('nav [data-section-error]')].map((badge) => badge.textContent)).toEqual(['1 error', '1 error'])
  })

  it('focuses the first bad field in section order, switching section first', async () => {
    await refuse([cause('spec.storage.size'), cause('spec.networking.hostname')])
    // Networking precedes Storage in the schema, so it is the one that takes focus.
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__networking_hostname$/) })
    expect(document.querySelector<HTMLElement>('[id$="__networking_hostname"]')?.closest('[style*="display: none"]')).toBeNull()
  })

  it('a link in the alert switches to the field\'s section and focuses it', async () => {
    await refuse([cause('spec.image'), cause('spec.storage.size')])
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__image$/) })
    fireEvent.click(within(alertEl() as HTMLElement).getByRole('link', { name: 'Size' }))
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__storage_size$/) })
    expect(document.querySelector<HTMLElement>('[id$="__storage_size"]')?.closest('[style*="display: none"]')).toBeNull()
  })
})

describe('frame 2: a cause that matches no visible field', () => {
  it('lists it as "Also refused: <path>: <message>" next to the matched ones', async () => {
    await refuse([
      cause('spec.replicas'),
      cause('metadata.labels', 'Invalid value: "Team A": a valid label must be an empty string', 'FieldValueInvalid'),
      cause('spec.nodeSelector', 'Unsupported value: "gpu": supported values: "standard", "highmem"', 'FieldValueNotSupported'),
    ])
    const alert = alertEl() as HTMLElement
    expect(within(alert).getByText('1 field needs attention')).toBeTruthy()
    expect(alert.textContent).toContain('Also refused: metadata.labels: Invalid value: "Team A": a valid label must be an empty string')
    expect(alert.textContent).toContain('Also refused: spec.nodeSelector: Unsupported value: "gpu": supported values: "standard", "highmem"')
    await errorShown('Replicas', ['Required'])
  })

  it('a field the form hides counts as unmatched', async () => {
    await refuse([cause('spec.image'), cause('spec.nodePort', 'Invalid value: 1: out of range', 'FieldValueInvalid')])
    expect((alertEl() as HTMLElement).textContent).toContain('Also refused: spec.nodePort: Invalid value: 1: out of range')
    expect(within(alertEl() as HTMLElement).getByText('1 field needs attention')).toBeTruthy()
  })

  it('a cause with an empty field is "Also refused: <message>"', async () => {
    await refuse([cause('spec.image'), cause('', 'the resource is over quota', 'FieldValueForbidden')])
    expect((alertEl() as HTMLElement).textContent).toContain('Also refused: the resource is over quota')
    expect((alertEl() as HTMLElement).textContent).not.toContain('Also refused: :')
  })
})

describe('frame 2: every cause unmatched', () => {
  it('titles the alert "Save refused": no count, no dots, no field marks, no focus move', async () => {
    await refuse([cause('metadata.labels', 'bad label', 'FieldValueInvalid'), cause('', 'over quota', 'FieldValueForbidden')])
    expect(state.answered).toEqual([true])
    const alert = alertEl() as HTMLElement
    expect(within(alert).getByText('Save refused')).toBeTruthy()
    expect(alert.textContent).not.toMatch(/need attention|needs attention/)
    // The first cause is said plainly; only the one after it is "also".
    expect(alert.textContent).toContain('metadata.labels: bad label')
    expect(alert.textContent).not.toContain('Also refused: metadata.labels')
    expect(alert.textContent).toContain('Also refused: over quota')
    expect(document.querySelectorAll('[data-section-error]')).toHaveLength(0)
    expect(document.querySelectorAll('.ant-form-item-has-error')).toHaveLength(0)
    expect(document.activeElement === document.body || document.activeElement?.tagName === 'BUTTON').toBe(true)
  })
})

describe('mapping: metadata, array items, the cap', () => {
  it('metadata.name and metadata.namespace are the form\'s Name and Namespace fields', async () => {
    await refuse([cause('metadata.name', 'Invalid value: "Web": a lowercase RFC 1123 label must consist of lower case alphanumeric characters', 'FieldValueInvalid'), cause('metadata.namespace')])
    await errorShown('Name', ['A lowercase RFC 1123 label must consist of lower case alphanumeric characters'])
    await errorShown('Namespace', ['Required'])
    expect(within(alertEl() as HTMLElement).getByText('2 fields need attention')).toBeTruthy()
  })

  it('an array index is the item: spec.ports[0].port is Port in item 1 of Ports', async () => {
    await refuse([cause('spec.ports[0].port', 'Invalid value: 70000: must be between 1 and 65535', 'FieldValueInvalid')])
    expect(within(alertEl() as HTMLElement).getByRole('link', { name: 'Port (Ports, item 1)' })).toBeTruthy()
    const ports = [...document.querySelectorAll<HTMLElement>('.ant-form-item')].filter((el) => el.querySelector('input[id$="__ports_0_port"], input[id$="__ports_1_port"]'))
    await waitFor(() => { expect(errorsOf(ports[0])).toEqual(['Must be between 1 and 65535']) })
    expect(errorsOf(ports[1])).toEqual([])
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__ports_0_port$/) })
  })

  it('an array item inside a section puts the dot on that section', async () => {
    await refuse([cause('spec.networking.routes[1].path', 'Invalid value: "x": must start with /', 'FieldValueInvalid')])
    await waitFor(() => { expect(dots()).toEqual(['Networking']) })
    expect(within(alertEl() as HTMLElement).getByRole('link', { name: 'Path (Routes, item 2)' })).toBeTruthy()
  })

  it('lists at most 5 links, then "and N more"', async () => {
    await refuse(['spec.image', 'spec.replicas', 'metadata.name', 'metadata.namespace', 'spec.networking.hostname', 'spec.storage.size', 'spec.ports[0].port'].map((field) => cause(field)))
    const alert = alertEl() as HTMLElement
    expect(within(alert).getByText('7 fields need attention')).toBeTruthy()
    expect(within(alert).getAllByRole('link')).toHaveLength(5)
    expect(within(alert).getByText('and 2 more')).toBeTruthy()
  })
})

describe('editing', () => {
  it('clears that field\'s error and its section dot, and leaves the others', async () => {
    await refuse([cause('spec.image'), cause('spec.networking.hostname')])
    await waitFor(() => { expect(dots()).toEqual(['General', 'Networking']) })
    await errorShown('Image', ['Required'])
    await errorShown('Hostname', ['Required'])
    fireEvent.change(document.querySelector('input[id$="__image"]') as HTMLInputElement, { target: { value: 'nginx:2' } })
    await waitFor(() => { expect(errorsOf(itemOf('Image'))).toEqual([]) })
    await waitFor(() => { expect(dots()).toEqual(['Networking']) })
    expect(itemOf('Hostname').className).toContain('ant-form-item-has-error')
  })

  it('the summary follows the fixed fields: the count drops and the link goes', async () => {
    await refuse([cause('spec.image'), cause('spec.replicas')])
    const alert = alertEl() as HTMLElement
    expect(within(alert).getByText('2 fields need attention')).toBeTruthy()
    await errorShown('Image', ['Required'])
    fireEvent.change(document.querySelector('input[id$="__image"]') as HTMLInputElement, { target: { value: 'nginx:2' } })
    await waitFor(() => { expect(within(alertEl() as HTMLElement).getByText('1 field needs attention')).toBeTruthy() })
    expect(within(alertEl() as HTMLElement).queryByRole('link', { name: 'Image' })).toBeNull()
    expect(within(alertEl() as HTMLElement).getByRole('link', { name: 'Replicas' })).toBeTruthy()
  })

  it('every field fixed: only the unmatched lines remain', async () => {
    await refuse([cause('spec.image'), cause('metadata.labels', 'bad label', 'FieldValueInvalid')])
    await errorShown('Image', ['Required'])
    fireEvent.change(document.querySelector('input[id$="__image"]') as HTMLInputElement, { target: { value: 'nginx:2' } })
    await waitFor(() => { expect(within(alertEl() as HTMLElement).getByText('Save refused')).toBeTruthy() })
    expect(alertEl()?.querySelectorAll('a')).toHaveLength(0)
    // Nothing else is said, so it is the one reason, not an "also".
    expect(alertEl()?.textContent).toContain('metadata.labels: bad label')
    expect(alertEl()?.textContent).not.toContain('Also refused')
  })

  it('every field fixed and nothing unmatched: no Alert', async () => {
    await refuse([cause('spec.image')])
    await errorShown('Image', ['Required'])
    fireEvent.change(document.querySelector('input[id$="__image"]') as HTMLInputElement, { target: { value: 'nginx:2' } })
    await waitFor(() => { expect(alertEl()).toBeNull() })
  })

  it('the next save clears the previous refusal', async () => {
    await refuse([cause('spec.image')])
    expect(alertEl()).not.toBeNull()
    state.causes = []
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(state.answered).toEqual([true, false]) })
    expect(alertEl()).toBeNull()
    expect(document.querySelectorAll('[data-section-error]')).toHaveLength(0)
  })
})

describe('frame 3: anything else is today\'s behaviour', () => {
  it('no causes: the callback answers false and nothing is drawn', async () => {
    await refuse([])
    expect(state.answered).toEqual([false])
    expect(alertEl()).toBeNull()
    expect(document.querySelectorAll('.ant-form-item-has-error')).toHaveLength(0)
    expect(document.querySelectorAll('[data-section-error]')).toHaveLength(0)
  })
})

describe('frame 4: phone width', () => {
  it('the badge rides on the section chip, inside the nav button', async () => {
    await refuse([cause('spec.networking.hostname')])
    await waitFor(() => { expect(dots()).toEqual(['Networking']) })
    const dot = document.querySelector('nav [data-section-error]') as HTMLElement
    expect(dot.closest('nav > button')).not.toBeNull()
    expect(dot.textContent).toBe('1 error')
  })
})

void act
