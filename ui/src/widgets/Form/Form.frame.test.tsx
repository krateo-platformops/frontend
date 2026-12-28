// @vitest-environment jsdom
/**
 * The form's frame (mockup screen 01): every section is a card on one scroll with an outline beside
 * it that says each section's state; "Name and location" holds name and namespace side by side;
 * loose fields are "General"; labels are humanised from keys, and the keys show only with "Show keys".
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

const scrolled: string[] = []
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
  window.HTMLElement.prototype.scrollIntoView = function scrollIntoView(this: HTMLElement) {
    scrolled.push(this.dataset.formSection ?? '')
  }
})
afterEach(() => {
  cleanup()
  scrolled.length = 0
})

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the section and field order */
const SCHEMA = {
  type: 'object',
  required: ['name', 'namespace', 'database'],
  properties: {
    name: { type: 'string', description: 'Lowercase letters, digits and dashes.' },
    namespace: { type: 'string', enum: ['team-payments', 'team-search'] },
    instances: { type: 'integer', default: 3, description: 'Number of instances.' },
    imageName: { type: 'string' },
    description: { type: 'string', description: 'Description of this cluster, as long as a sentence can be when it goes on and on.' },
    enablePDB: { type: 'boolean', description: 'Manage PodDisruptionBudget resources.' },
    max_connections: { type: 'integer' },
    database: { type: 'object', required: ['dbName'], properties: { dbName: { type: 'string' }, owner: { type: 'string' } } },
    resources: { type: 'object', description: 'What each instance may use.', properties: { cpu: { type: 'string' }, memory: { type: 'string' } } },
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
/* eslint-disable sort-keys/sort-keys-fix -- the property order is the section and field order */
const DEPLOY = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    deploy: { type: 'object', properties: { target: { type: 'object', title: 'Target cluster', properties: { clusterName: { type: 'string', title: 'Cluster name' } } } } },
    resources: { type: 'object', properties: { requests: { type: 'object', properties: { cpu: { type: 'string' } } }, limits: { type: 'object', properties: { cpu: { type: 'string' } } } } },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const outline = () => screen.getByRole('navigation', { name: 'Sections' })
const item = (name: string) => within(outline()).getByRole('button', { name: new RegExp(`^${name}`) })
const cards = () => [...document.querySelectorAll<HTMLElement>('[data-form-section]')]

describe('the frame', () => {
  it('puts every section on one scroll: a card each, none hidden, in the order Name and location, General, then the objects', () => {
    open()
    expect(cards().map((card) => card.dataset.formSection)).toEqual(['__location__', '__general__', 'database', 'resources'])
    expect(cards().map((card) => card.querySelector('h4')?.textContent)).toEqual(['Name and location', 'General', 'Database', 'Resources'])
    cards().forEach((card) => { expect(card.style.display).toBe('') })
    expect(within(outline()).getAllByRole('button').map((button) => button.firstElementChild?.textContent)).toEqual(['Name and location', 'General', 'Database', 'Resources'])
  })

  it('holds name and namespace side by side in Name and location, with a description of the section', () => {
    open()
    const [location] = cards()
    const row = location.querySelector('[class*="pairRow"]') as HTMLElement
    // A two-value namespace is segments (screen 03): its id is on the radio group, not on an input.
    expect([...row.querySelectorAll('input:not([type="radio"]), [role="radiogroup"]')].map((control) => control.id.replace(/^.*?__/, ''))).toEqual(['name', 'namespace'])
    expect(within(location).getByText('What it is called and where it lives.')).toBeTruthy()
  })

  it('says Name, with a hint about the name alone, when the form has no namespace field', () => {
    const { namespace: _namespace, ...withoutNamespace } = SCHEMA.properties
    open({ schema: { ...SCHEMA, properties: withoutNamespace } })
    const [location] = cards()
    expect(location.querySelector('h4')?.textContent).toBe('Name')
    expect(within(location).getByText('What it is called.')).toBeTruthy()
    expect(within(location).queryByText('What it is called and where it lives.')).toBeNull()
    expect(within(outline()).getAllByRole('button')[0].firstElementChild?.textContent).toBe('Name')
  })

  it('pairs the short fields of General, and leaves the long one between them alone', () => {
    open()
    const rows = [...cards()[1].querySelectorAll('[class*="pairRow"]')].map((row) => [...row.querySelectorAll('input, button[role="switch"]')].map((control) => control.id.replace(/^.*?__/, '')))
    expect(rows).toEqual([['instances', 'imageName'], ['enablePDB', 'max_connections']])
    expect(cards()[1].querySelector('[class*="pairRow"] [id$="__description"]')).toBeNull()
  })

  it('shows a group\'s own description under its heading, and humanises titles and labels from keys', () => {
    open()
    expect(within(cards()[3]).getByText('What each instance may use.')).toBeTruthy()
    expect(within(cards()[1]).getByText('Image name')).toBeTruthy()
    expect(within(cards()[1]).getByText('Enable PDB')).toBeTruthy()
    expect(within(cards()[1]).getByText('Max connections')).toBeTruthy()
    expect(within(cards()[2]).getByText('Db name')).toBeTruthy()
  })

  it('does not make up Name and location for a schema with no name or namespace', () => {
    open({ schema: { properties: { a: { properties: { x: { type: 'string' } }, type: 'object' }, b: { properties: { y: { type: 'string' } }, type: 'object' }, c: { properties: { z: { type: 'string' } }, type: 'object' } }, type: 'object' } })
    expect(cards().map((card) => card.dataset.formSection)).toEqual(['a', 'b', 'c'])
  })

  it('keeps two small sections compact: no outline, no cards (sections.ts isFramed)', () => {
    open({ schema: { properties: { a: { properties: { x: { type: 'string' } }, type: 'object' }, b: { properties: { y: { type: 'string' } }, type: 'object' } }, type: 'object' } })
    expect(document.querySelector('nav')).toBeNull()
    expect(cards()).toHaveLength(0)
  })

  it('leaves a form with fewer than two sections flat: no outline, no cards', () => {
    open({ schema: { properties: { a: { type: 'string' }, b: { type: 'string' } }, type: 'object' } })
    expect(document.querySelector('nav')).toBeNull()
    expect(cards()).toHaveLength(0)
  })
})

describe('the outline', () => {
  it('says each section\'s state: done, N left, or the plain field count', () => {
    open({ initialValues: { name: 'orders-db', namespace: 'team-payments' } })
    expect(item('Name and location').getAttribute('data-outline-state')).toBe('done')
    expect(item('Name and location').textContent).toBe('Name and location')
    expect(item('Database').getAttribute('data-outline-state')).toBe('left')
    expect(item('Database').textContent).toBe('Database1 left')
    expect(item('General').getAttribute('data-outline-state')).toBe('plain')
    expect(item('Resources').getAttribute('data-outline-state')).toBe('plain')
    expect(item('General').querySelector('[class*="secCount"]')?.textContent).toBe('5')
  })

  it('counts what is left as the person fills it in', async () => {
    open()
    expect(item('Name and location').textContent).toBe('Name and location2 left')
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__name"]') as HTMLInputElement, { target: { value: 'orders-db' } })
    await waitFor(() => { expect(item('Name and location').textContent).toBe('Name and location1 left') })
    // The count of what is left is said once, in the action bar beside the button; the outline keeps its per-section marks.
    expect(screen.queryByText(/required filled/)).toBeNull()
    expect(document.querySelector('[data-outline-progress]')).toBeNull()
  })

  it('a section holding one group and nothing else draws one heading, not one for the card and one for the group', () => {
    open({ schema: DEPLOY })
    const card = document.querySelector('[data-form-section="deploy"]') as HTMLElement
    expect(card.querySelector('[data-form-section-title]')?.textContent).toBe('Deploy')
    expect(card.querySelector('h5')).toBeNull()
    expect(within(card).getByLabelText('Cluster name')).toBeTruthy()
    // CONTROL: a section with two groups keeps each group's heading
    const two = document.querySelector('[data-form-section="resources"]') as HTMLElement
    expect(two.querySelectorAll('h5')).toHaveLength(2)
  })

  it('says the errors a failed submit finds, and replaces "left" with them', async () => {
    open()
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(item('Name and location').textContent).toBe('Name and location2 errors') })
    expect(item('Name and location').getAttribute('data-outline-state')).toBe('errors')
    expect(document.querySelector('[data-form-section="__location__"]')?.className).toContain('secCardErring')
  })

  it('scrolls to a section, marks it, and puts focus on its heading', () => {
    open()
    expect(item('Name and location').getAttribute('aria-current')).toBe('true')
    fireEvent.click(item('Resources'))
    expect(scrolled).toEqual(['resources'])
    expect(item('Resources').getAttribute('aria-current')).toBe('true')
    expect(item('Name and location').getAttribute('aria-current')).toBeNull()
    expect(document.activeElement?.textContent).toBe('Resources')
  })
})

describe('Show keys', () => {
  const keys = () => [...document.querySelectorAll('[class*="fieldKey"]')].map((key) => key.textContent)

  it('is off by default, and turns the schema key of every field on and off', () => {
    open()
    expect(keys()).toEqual([])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show keys' }))
    expect(keys()).toEqual(expect.arrayContaining(['name', 'namespace', 'instances', 'imageName', 'enablePDB', 'max_connections', 'dbName']))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show keys' }))
    expect(keys()).toEqual([])
  })
})

describe('fieldLayout', () => {
  it('forces a field full width and a pairing, over the automatic pairing', () => {
    open({ fieldLayout: [{ fields: ['instances'] }, { fields: ['imageName', 'enablePDB'] }] })
    const rows = [...cards()[1].querySelectorAll('[class*="pairRow"]')].map((row) => [...row.querySelectorAll('input, button[role="switch"]')].map((control) => control.id.replace(/^.*?__/, '')))
    expect(rows).toEqual([['imageName', 'enablePDB']])
  })
})

describe('the frame\'s header, action bar and empty fields', () => {
  const header = () => document.querySelector<HTMLElement>('[data-form-header]') as HTMLElement
  const status = () => document.querySelector<HTMLElement>('[data-form-attention]') as HTMLElement

  it('puts Show keys top right of the header, beside the title, when the form has one', () => {
    open({ title: 'PostgreSQL Cluster' })
    const toggle = within(header()).getByRole('checkbox', { name: 'Show keys' })
    expect(header().querySelector('[class*="frameTools"]')?.contains(toggle)).toBe(true)
    expect(within(header()).getByRole('heading', { name: 'PostgreSQL Cluster' })).toBeTruthy()
    expect(document.querySelectorAll('[class*="mono"], [class*="fieldKey"]')).toHaveLength(0)
    fireEvent.click(toggle)
    expect(document.querySelectorAll('[class*="fieldKey"]').length).toBeGreaterThan(0)
  })

  it('says the eyebrow from the schema title and the subtitle from its description, and nothing it was not given', () => {
    open({ schema: { ...SCHEMA, description: 'Fill in what this cluster needs.', title: 'postgres-cluster' }, title: 'PostgreSQL Cluster' })
    expect(header().textContent).toContain('New · postgres-cluster')
    expect(within(header()).getByText('Fill in what this cluster needs.')).toBeTruthy()
    cleanup()
    open({ title: 'PostgreSQL Cluster' })
    expect(header().textContent).toBe('PostgreSQL ClusterShow keys')
  })

  it('has no header at all when there is no title, eyebrow or subtitle', () => {
    open()
    expect(document.querySelector('[data-form-header]')).toBeNull()
  })

  it('names the required fields still empty in the action bar, and says all are filled when none is left', async () => {
    open({ initialValues: { name: 'a', namespace: 'team-search' } })
    expect(status().textContent).toBe('1 required field left:Db name.')
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__database_dbName"]') as Element, { target: { value: 'orders' } })
    await vi.waitFor(() => expect(status().textContent).toBe('All required fields filled'))
  })

  it('shows the schema default, or Optional, in an empty field, and min N in a number with a minimum', () => {
    open({ schema: { ...SCHEMA, properties: { ...SCHEMA.properties, imageName: { default: 'postgres:16', type: 'string' }, max_connections: { minimum: 1, type: 'integer' } } } })
    expect((document.querySelector<HTMLElement>('[id$="__imageName"]') as HTMLInputElement).placeholder).toBe('postgres:16')
    expect((document.querySelector<HTMLElement>('[id$="__description"]') as HTMLInputElement).placeholder).toBe('Optional')
    expect((document.querySelector<HTMLElement>('[id$="__name"]') as HTMLInputElement).placeholder).toBe('')
    expect(within(document.querySelector<HTMLElement>('[id$="__max_connections"]')?.closest('.ant-input-number') as HTMLElement).getByText('min 1')).toBeTruthy()
  })
})
