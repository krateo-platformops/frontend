// @vitest-environment jsdom
/**
 * A labelled `oneOf` of 2 to 4 options, none with a description and none longer than 16 characters in ANY shipped
 * language, is a segmented control (the sharing form's "Share with: Person / Group"); otherwise the Select or the cards
 * it was. The segments store the option's `const`, not its label.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
let agentDraft: Record<string, unknown> | null = null

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: agentDraft, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }),
}))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({
      addEventListener: noop,
      addListener: noop,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: noop,
      removeListener: noop,
    }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
beforeEach(() => {
  handleAction.mockClear()
  agentDraft = null
  localStorage.clear()
})
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

/* eslint-disable sort-keys/sort-keys-fix */
// Three sections (Name and location, General, Details): framed (sections.ts isFramed), where a short choice is segments.
const field = (options: object[], extra: object = {}) => JSON.stringify({
  type: 'object',
  properties: { kind: { type: 'string', title: 'Share with', enum: options.map((option) => (option as { const: string }).const), oneOf: options, ...extra }, name: { type: 'string', title: 'Name' }, details: { type: 'object', title: 'Details', properties: { note: { type: 'string', title: 'Note' } } } },
  required: ['kind', 'name'],
})
/* eslint-enable sort-keys/sort-keys-fix */
const PERSON_GROUP = [{ const: 'person', title: 'Person' }, { const: 'group', title: 'Group' }]
const widgetData = (stringSchema: string): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { name: 'ada' },
  stringSchema,
  submitActionId: 'submit',
})
const renderForm = (stringSchema: string) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData(stringSchema)} />)
const kindItem = () => screen.getByText('Share with', { selector: '[class*="fieldName"]' }).closest('.ant-form-item') as HTMLElement
const isSegments = () => kindItem().querySelector('.ant-segmented') !== null
const isSelect = () => kindItem().querySelector('.ant-select') !== null

describe('Form: labelled options as segments', () => {
  it('draws two short labelled options as segments, and submits the const', async () => {
    renderForm(field(PERSON_GROUP))
    expect(isSegments()).toBe(true)
    expect(isSelect()).toBe(false)
    expect(within(kindItem()).getByText('Person')).toBeTruthy()
    fireEvent.click(within(kindItem()).getByText('Group'))
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    expect(handleAction.mock.calls[0][2]).toMatchObject({ kind: 'group', name: 'ada' })
  })

  it('keeps the Select for five options, the cards for described ones, and the Select for a label of 17 characters', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((value) => ({ const: value, title: value.toUpperCase() }))
    renderForm(field(five))
    expect(isSelect()).toBe(true)
    cleanup()
    renderForm(field(PERSON_GROUP.map((option) => ({ ...option, description: 'Means it.' }))))
    expect(isSegments()).toBe(false)
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    cleanup()
    renderForm(field([{ const: 'person', title: 'Person' }, { const: 'group', title: 'A group of people!!' }]))
    expect(isSelect()).toBe(true)
    expect(isSegments()).toBe(false)
  })

  it('keeps the Select for an option that is disabled, and for one that is grouped', () => {
    renderForm(field([{ const: 'person', title: 'Person' }, { const: 'group', disabled: true, title: 'Group' }]))
    expect(isSegments()).toBe(false)
    cleanup()
    renderForm(field([{ const: 'person', group: 'People', title: 'Person' }, { const: 'group', title: 'Group' }]))
    expect(isSegments()).toBe(false)
  })

  it('the same schema: segments while its labels are short in the language shown, the Select when they are long; the payload is the same', async () => {
    const options = [{ const: 'person', title: 'Person', titleLocales: { en: 'Person', it: 'Una persona qualunque' } }, { const: 'group', title: 'Group', titleLocales: { en: 'Group', it: 'Gruppo' } }]
    const drawnIn = async (language: 'en' | 'it') => {
      await setLocale(language)
      handleAction.mockClear()
      const { unmount } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={{ ...widgetData(field(options)), initialValues: { kind: 'group', name: 'ada' } }} />)
      const control = isSegments() ? 'segments' : 'select'
      fireEvent.submit(document.querySelector('form') as HTMLFormElement)
      await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
      const [[, , payload]] = handleAction.mock.calls
      unmount()
      return { control, payload }
    }
    const english = await drawnIn('en')
    const italian = await drawnIn('it')
    expect([english.control, italian.control]).toEqual(['segments', 'select'])
    expect(english.payload).toMatchObject({ kind: 'group', name: 'ada' })
    expect(italian.payload).toEqual(english.payload)
  })
})
