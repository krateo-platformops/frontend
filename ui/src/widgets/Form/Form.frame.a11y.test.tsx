// @vitest-environment jsdom
/**
 * The frame is usable without a mouse and without sight: axe finds nothing wrong with the outline and
 * the cards, the outline is a labelled navigation whose items are buttons, and the section in view is
 * `aria-current`. (Colour contrast is judged in the browser, by the e2e screenshots.)
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form from './Form'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
  window.HTMLElement.prototype.scrollIntoView = noop
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the section and field order */
const schema = {
  type: 'object',
  required: ['name', 'database'],
  properties: {
    name: { type: 'string', title: 'Name' },
    namespace: { type: 'string', title: 'Namespace' },
    instances: { type: 'integer', title: 'Instances' },
    database: { type: 'object', title: 'Database', required: ['dbName'], properties: { dbName: { type: 'string', title: 'Database name' } } },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const open = () => render(
  <Form
    resourcesRefs={{ items: [] }}
    uid='u'
    widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, schema, submitActionId: 'submit' }}
  />,
)

describe('the frame, accessibly', () => {
  it('has no axe violations, with Show keys off and on', async () => {
    const { container } = open()
    const run = () => axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
    expect((await run()).violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(' | ')}`)).toEqual([])
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show keys' }))
    expect((await run()).violations.map(({ id }) => id)).toEqual([])
  }, 60_000)

  it('names the outline, and each card by a heading a screen reader can jump to', () => {
    open()
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual(['Name and location', 'General', 'Database'])
  })

  it('reaches the outline items with Tab and scrolls with Enter, moving focus to the section heading', async () => {
    const user = userEvent.setup()
    open()
    screen.getByRole('checkbox', { name: 'Show keys' }).focus()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Name and location/ }))
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Database/ }))
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Database' }))
  })
})
