// @vitest-environment jsdom
/**
 * `submitDisabledWhenPristine`: the primary button is off exactly while the form's one count of changes is 0, the count that the bar
 * and a drawer's footer show. Every form of the portal that uses the flag is opened here with its own schema and starting values.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type ComponentType, Profiler } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import ColorPicker from '../ColorPicker/ColorPicker'
import DatePicker from '../DatePicker/DatePicker'
import Input from '../Input/Input'
import InputNumber from '../InputNumber/InputNumber'
import Radio from '../Radio/Radio'
import Select from '../Select/Select'
import Switch from '../Switch/Switch'

import Form, { type FormWidgetData } from './Form'

const state = vi.hoisted(() => ({
  controls: {} as Record<string, () => React.ReactNode>,
  handleAction: vi.fn((..._args: unknown[]) => Promise.resolve()),
  insideDrawer: false,
  slot: null as HTMLElement | null,
}))

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: state.handleAction, isActionLoading: false }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ close: undefined, footerSlot: state.slot, insideDrawer: state.insideDrawer, setDrawerData: () => undefined }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: ({ widgetEndpoint }: { widgetEndpoint: string }) => state.controls[widgetEndpoint]() }))
vi.mock('react-router', () => ({ useLocation: () => ({ pathname: '/', search: '' }), useNavigate: () => vi.fn(), useSearchParams: () => [new URLSearchParams(), vi.fn()] }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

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
  state.handleAction.mockClear()
  state.controls = {}
  state.insideDrawer = false
  state.slot = null
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  state.slot?.remove()
})

type Data = Partial<FormWidgetData>
const PLACES = ['page', 'page with the bar', 'drawer'] as const
type Place = typeof PLACES[number]

const primary = () => document.querySelector<HTMLButtonElement>('button[type="submit"]')
/** What the button was at each commit of the page: `true` = it could be pressed. */
let pressable: boolean[] = []
const isOn = () => !!primary() && !primary()!.disabled
const settle = () => new Promise((resolve) => { setTimeout(resolve, 60) })
const said = () => document.querySelector('[data-form-unsaved]')?.textContent ?? ''

const open = (data: Data, place: Place = 'page', items: string[] = []) => {
  if (place === 'drawer') {
    state.insideDrawer = true
    state.slot = document.body.appendChild(document.createElement('div'))
  }
  pressable = []
  const element = (more: Data = {}) => (
    <Profiler id='form' onRender={() => { pressable.push(isOn()) }}>
      <Form
        resourcesRefs={{ items: items.map((id) => ({ allowed: true, id, path: id, payload: {}, verb: 'GET' as const })) }}
        uid='u'
        widgetData={{
          actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
          buttonConfig: { primary: { label: 'Save' } },
          submitActionId: 'submit',
          submitDisabledWhenPristine: true,
          ...(place === 'page with the bar' ? { unsavedChangesBar: true } : {}),
          ...(items.length ? { items: items.map((resourceRefId) => ({ resourceRefId })) } : {}),
          ...data,
          ...more,
        }}
      />
    </Profiler>
  )
  const view = render(element())
  return { ...view, again: (more: Data) => { view.rerender(element(more)) } }
}
const on = () => waitFor(() => { expect(isOn()).toBe(true) })
const off = () => waitFor(() => { expect(isOn()).toBe(false) })
const type = (label: string, value: string) => { fireEvent.change(screen.getByLabelText(label), { target: { value } }) }
/** The same by the field's name, where the label carries a mark or a help text. */
const typeIn = (name: string, value: string) => { fireEvent.change(document.querySelector(`[id$="__${name}"]`)!, { target: { value } }) }
const pick = async (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }))
  const found = await waitFor(() => [...document.querySelectorAll<HTMLElement>('.ant-select-item-option')].find((node) => node.textContent === option)!)
  fireEvent.click(found)
}
const clear = (label: string) => { fireEvent.click(screen.getByRole('combobox', { name: label }).closest('.ant-select')!.querySelector('.ant-select-clear')!) }

/** A control of its own in a composed form, drawn by the real widget. */
const control = (Widget: ComponentType<never>, widgetData: Record<string, unknown>) => {
  const Drawn = Widget as unknown as ComponentType<Record<string, unknown>>
  state.controls[widgetData.name as string] = () => <Drawn resourcesRefs={{ items: [] }} uid={`uid-${widgetData.name as string}`} widgetData={widgetData} />
}

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const FIELDS = {
  type: 'object',
  properties: {
    name: { title: 'Name', type: 'string' },
    workers: { title: 'Workers', type: 'integer', minimum: 1 },
    tags: { title: 'Tags', type: 'array', items: { type: 'string' } },
  },
} as FormWidgetData['schema']
/* eslint-enable sort-keys/sort-keys-fix */
const SIZES = [{ label: 'Small', value: 's' }, { label: 'Large', value: 'l' }]

describe.each(PLACES)('the primary button follows the count of changes: %s', (place) => {
  it('a text with no starting value: on when filled, off when emptied', async () => {
    open({ schema: FIELDS }, place)
    expect(isOn()).toBe(false)
    type('Name', 'web')
    await on()
    expect(place === 'page' ? '1 unsaved change' : said()).toBe('1 unsaved change')
    type('Name', '')
    await off()
  })

  it('a number with no starting value: on when filled, off when emptied', async () => {
    open({ initialValues: { name: 'web' }, schema: FIELDS }, place)
    type('Workers', '4')
    await on()
    type('Workers', '')
    await off()
  })

  it('tags with no starting value: on when one is added, off when it is removed', async () => {
    control(Select, { label: 'Tags', mode: 'tags', name: 'tags', options: [] })
    open({}, place, ['tags'])
    const box = screen.getByRole('combobox', { name: 'Tags' })
    fireEvent.change(box, { target: { value: 'blue' } })
    fireEvent.keyDown(box, { code: 'Enter', key: 'Enter', keyCode: 13 })
    await on()
    fireEvent.click(document.querySelector('.ant-select-selection-item-remove')!)
    await off()
  })

  it('a choice with no starting value: on when chosen, off when cleared', async () => {
    control(Select, { allowClear: true, label: 'Size', name: 'size', options: SIZES })
    open({}, place, ['size'])
    await pick('Size', 'Large')
    await on()
    clear('Size')
    await off()
  })

  it('a value the form opened with: on when cleared, off when set back', async () => {
    control(Select, { allowClear: true, label: 'Size', name: 'size', options: SIZES })
    control(Input, { label: 'Name', name: 'name' })
    open({ initialValues: { name: 'web', size: 's' } }, place, ['size', 'name'])
    await settle()
    expect(pressable).not.toContain(true)
    clear('Size')
    await on()
    await pick('Size', 'Small')
    await off()
    type('Name', '')
    await on()
    type('Name', 'web')
    await off()
  })

  it('Enter in a field is held exactly while the button is off', async () => {
    open({ schema: FIELDS }, place)
    const send = () => { fireEvent.submit(document.querySelector('form')!) }
    send()
    await settle()
    expect(state.handleAction).not.toHaveBeenCalled()
    type('Name', 'web')
    await on()
    send()
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
  })

  it('"Review" is held by the same count', async () => {
    open({ reviewBeforeSubmit: true, schema: FIELDS }, place)
    expect(isOn()).toBe(false)
    fireEvent.submit(document.querySelector('form')!)
    await settle()
    expect(document.querySelector('form')!.closest('[style*="display: none"]')).toBeNull()
    type('Workers', '4')
    await on()
    await userEvent.click(primary()!)
    const save = await screen.findByRole<HTMLButtonElement>('button', { name: 'Save' })
    expect(save.disabled).toBe(false)
  })
})

describe('what a form opens with is no change, at any commit', () => {
  it.each(PLACES)('a control that fills in its own default: %s', async (place) => {
    control(Input, { defaultValue: 'eu', label: 'Region', name: 'region' })
    control(Switch, { defaultChecked: true, label: 'Backups', name: 'backups' })
    control(DatePicker, { defaultValue: '2026-01-15T00:00:00.000Z', label: 'Until', name: 'until' })
    control(Input, { label: 'Name', name: 'name' })
    open({ initialValues: { name: 'web' } }, place, ['region', 'backups', 'until', 'name'])
    await settle()
    expect(said()).toBe('')
    expect(isOn()).toBe(false)
    expect(pressable).not.toContain(true)
    fireEvent.click(screen.getByRole('switch'))
    await on()
  })

  it('a control that is drawn later than the form', async () => {
    control(Input, { defaultValue: 'eu', label: 'Region', name: 'region' })
    const later = state.controls.region
    let ready = false
    state.controls.region = () => (ready ? later() : null)
    const { again } = open({ initialValues: { name: 'web' } }, 'page with the bar', ['region'])
    ready = true
    again({ layout: 'vertical' })
    await settle()
    expect(screen.getByLabelText<HTMLInputElement>('Region').value).toBe('eu')
    expect(pressable).not.toContain(true)
  })

  it('values that arrive after the form is drawn', async () => {
    const { again } = open({ initialValues: {}, schema: FIELDS })
    again({ initialValues: { name: 'web', workers: 4 } })
    expect(isOn()).toBe(false)
    await settle()
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('web')
    expect(isOn()).toBe(false)
  })

  it('a value of another type or spelling than the control gives back', async () => {
    control(InputNumber, { label: 'Size', name: 'size' })
    control(ColorPicker, { label: 'Colour', name: 'colour' })
    open({ initialValues: { colour: '#9E00FF', name: 'web', size: '14' } }, 'page with the bar', ['size', 'colour'])
    await settle()
    expect(pressable).not.toContain(true)
    cleanup()
    open({ initialValues: { name: 7, workers: '4' }, schema: FIELDS })
    await settle()
    expect(pressable).not.toContain(true)
  })
})

describe('the fields the count leaves out', () => {
  it('a hidden root field with a value of the page does not switch the button on', async () => {
    const hidden = open({ initialValues: { name: 'web' }, propertiesToHide: ['workers'], schema: FIELDS })
    hidden.again({ initialValues: { name: 'web', workers: 9 }, propertiesToHide: ['workers'] })
    await settle()
    expect(pressable).not.toContain(true)
    type('Name', 'web-2')
    await on()
  })

  it.each(PLACES)('a typed secret switches it on, clearing it switches it off, and its value is in no text: %s', async (place) => {
    /* eslint-disable-next-line sort-keys/sort-keys-fix -- the property order is the field order */
    open({ initialValues: { name: 'web' }, schema: { type: 'object', properties: { name: { title: 'Name', type: 'string' }, password: { format: 'password', title: 'Password', type: 'string' } } } }, place)
    expect(isOn()).toBe(false)
    type('Password', 'made-up-words')
    await on()
    expect(document.body.textContent).not.toContain('made-up-words')
    type('Password', '')
    await off()
  })
})

/** The six forms of the portal with the flag: their own schemas or controls, and the values each opens with. */
/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const text = (title: string) => ({ title, type: 'string' })
const DURATION = '^(?=.*[1-9])([0-9]+(\\.[0-9]+)?(ns|us|µs|ms|s|m|h))+$'
const CONTROLLER = {
  type: 'object',
  required: ['runsIn', 'pool', 'poolShared', 'poolZero'],
  properties: {
    runsIn: { type: 'string', title: 'Runs in', enum: ['own', 'pool'] },
    pool: { type: 'string', title: 'Pool', minLength: 1, maxLength: 54, pattern: '^[a-z0-9]([-a-z0-9]*[a-z0-9])?$' },
    workers: { type: 'integer', title: 'Compositions at a time', minimum: 1, maximum: 512 },
    resyncInterval: { type: 'string', title: 'Check for drift every', pattern: DURATION },
    profile: { type: 'string', title: 'Profile', maxLength: 253 },
    poolShared: { type: 'string', title: 'Helm waiting time, kept revisions, memory target', enum: ['pool'], oneOf: [{ const: 'pool', title: 'Same for the whole pool' }] },
    poolZero: { type: 'string', title: 'Scale to zero', enum: ['no'], oneOf: [{ const: 'no', title: 'Not possible in a pool' }] },
    scaleToZero: { type: 'boolean', title: 'Scale to zero' },
    scaleToZeroHoldDown: { type: 'string', title: 'Stop after', pattern: DURATION },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */
const when = (name: string, on_: string, value: Record<string, unknown>) => ({ dependsOn: { conditionType: 'value', name: on_, value }, name })
const inPool = { stringValue: 'pool', type: 'string' }
const own = { stringValue: 'own', type: 'string' }
const controller = (initialValues: Record<string, unknown>): Data => ({
  displayingDependencies: [when('pool', 'runsIn', inPool), when('poolShared', 'runsIn', inPool), when('poolZero', 'runsIn', inPool), when('scaleToZero', 'runsIn', own), when('scaleToZeroHoldDown', 'runsIn', own), when('scaleToZeroHoldDown', 'scaleToZero', { booleanValue: true, type: 'boolean' })] as unknown as FormWidgetData['displayingDependencies'],
  hasFeedback: 'none',
  initialValues,
  optionLabels: [{ name: 'runsIn', options: [{ description: 'One process for this blueprint.', label: 'A controller of its own', value: 'own' }, { description: 'One process for several blueprints.', label: 'A shared pool', value: 'pool' }] }],
  requiredMark: 'optional',
  stringSchema: JSON.stringify(CONTROLLER),
  suggestions: [{ name: 'pool', options: [{ value: 'shared' }] }],
})
const FIXED = { poolShared: 'pool', poolZero: 'no' }
const COLOURS = ['token.colorPrimary', 'token.colorBgContainer', 'token.colorBgLayout', 'token.colorBorder', 'token.colorText', 'custom.sidebar.bgGradientStart', 'custom.sidebar.bgGradientEnd', 'custom.menu.itemColor', 'custom.menu.itemHoverColor', 'custom.menu.itemSelectedBg', 'custom.menu.itemSelectedColor']
const theme = () => {
  control(Radio, { label: 'Mode', name: 'mode', options: [{ label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }] })
  control(InputNumber, { label: 'Font size (px)', name: 'token.fontSize' })
  control(Input, { label: 'Font family', name: 'token.fontFamily' })
  COLOURS.forEach((name) => { control(ColorPicker, { allowClear: true, label: name, name }) })
  return ['mode', 'token.fontSize', 'token.fontFamily', ...COLOURS]
}
const themeValues = (values: Record<string, unknown>) => ({ mode: '', 'token.fontFamily': '', 'token.fontSize': '', ...Object.fromEntries(COLOURS.map((name) => [name, ''])), ...values })
const brand = () => {
  control(Input, { label: 'Logo address', name: 'logoAddress' })
  control(Input, { label: 'Description', name: 'logoAlt' })
  control(Input, { label: 'Symbol address', name: 'symbolAddress' })
  return ['logoAddress', 'logoAlt', 'symbolAddress']
}
const language = () => {
  control(Select, { label: 'Default language', name: 'defaultLocale', options: [{ label: 'English', value: 'en' }, { label: 'Italiano', value: 'it' }] })
  return ['defaultLocale']
}
const CLUSTER = { properties: { secretKey: text('Kubeconfig secret key'), secretName: text('Kubeconfig secret name'), secretNamespace: text('Kubeconfig secret namespace') }, required: ['secretName', 'secretNamespace', 'secretKey'], type: 'object' } as FormWidgetData['schema']
const RENAME = { properties: { name: { ...text('Name'), maxLength: 64, pattern: '^[\\p{L}\\p{N}]([\\p{L}\\p{N} .,&\'’()/-]{0,62}[\\p{L}\\p{N}.)])?$' } }, type: 'object' } as FormWidgetData['schema']

const FORMS: [string, Place, () => string[], Data, () => void][] = [
  ['the controller of a blueprint, its own', 'drawer', () => [], controller({ ...FIXED, runsIn: 'own', scaleToZero: false }), () => { typeIn('workers', '4') }],
  ['the controller of a blueprint, scaled to zero', 'drawer', () => [], controller({ ...FIXED, resyncInterval: '15m', runsIn: 'own', scaleToZero: true, scaleToZeroHoldDown: '5m', workers: 2 }), () => { typeIn('scaleToZeroHoldDown', '') }],
  ['the controller of a blueprint, in a pool', 'drawer', () => [], controller({ ...FIXED, pool: 'shared', runsIn: 'pool', workers: 2 }), () => { typeIn('resyncInterval', '30s') }],
  ['the credentials of a cluster', 'drawer', () => [], { initialValues: { secretKey: 'kubeconfig', secretName: 'edge', secretNamespace: 'clusters' }, schema: CLUSTER }, () => { typeIn('secretName', 'edge-2') }],
  ['the name of a tenant that has none', 'drawer', () => [], { initialValues: { name: '' }, schema: RENAME }, () => { type('Name', 'Blue team') }],
  ['the logo and the symbol, none saved', 'page with the bar', brand, { initialValues: { logo: '', logoAddress: '', logoAlt: '', symbol: '', symbolAddress: '' } }, () => { type('Description', 'Example') }],
  ['the logo and the symbol, saved', 'page with the bar', brand, { initialValues: { logo: 'data:image/png;base64,iVBORw0KGgo=', logoAddress: '', logoAlt: 'Example', symbol: '', symbolAddress: 'https://example.test/s.svg' } }, () => { type('Description', '') }],
  ['the default language', 'page with the bar', language, { initialValues: { defaultLocale: 'en' } }, () => { void pick('Default language', 'Italiano') }],
  ['the theme, none saved', 'page with the bar', theme, { initialValues: themeValues({}) }, () => { type('Font size (px)', '15') }],
  ['the theme, saved', 'page with the bar', theme, { initialValues: themeValues({ mode: 'dark', 'token.colorPrimary': '#9E00FF', 'token.fontSize': 14 }) }, () => { type('Font size (px)', '') }],
]

describe('the forms of the portal that use the flag', () => {
  it.each(FORMS)('%s: off at every commit of the opening, on after a change', async (_name, place, controls, data, change) => {
    open(data, place, controls())
    await settle()
    expect(pressable.length).toBeGreaterThan(0)
    expect(pressable).not.toContain(true)
    expect(said()).toBe('')
    change()
    await on()
  })

  it('the controller: into a pool and back to its own is no change', async () => {
    open(controller({ ...FIXED, runsIn: 'own', scaleToZero: false }), 'drawer')
    fireEvent.click(screen.getByRole('radio', { name: /A shared pool/ }))
    await on()
    fireEvent.click(screen.getByRole('radio', { name: /A controller of its own/ }))
    await off()
    expect(within(state.slot!).queryByText(/unsaved/)).toBeNull()
  })
})
