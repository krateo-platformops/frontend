// @vitest-environment jsdom
/**
 * The Review step is usable without a mouse and without sight: axe finds nothing wrong with it, focus
 * lands on its heading when it opens, and Edit and "Show defaults" are reached with Tab and worked
 * with Enter and Space. (Colour contrast is judged in the browser, by the e2e screenshots: jsdom
 * has no layout or styles for axe to measure.)
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'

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
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const schema = {
  type: 'object',
  required: ['name', 'storage'],
  properties: {
    name: { type: 'string', title: 'Name' },
    strategy: { type: 'string', title: 'Update strategy', default: 'unsupervised' },
    image: { type: 'string', title: 'Image name' },
    storage: {
      type: 'object',
      title: 'Storage',
      required: ['size'],
      properties: { size: { type: 'string', title: 'Storage size' }, resources: { type: 'object', title: 'Resources', properties: { requests: { type: 'object', title: 'requests', properties: { cpu: { type: 'string', title: 'CPU' } } } } } },
    },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const reviewing = async () => {
  const { container } = render(
    <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>
      <Form
        resourcesRefs={{ items: [{ allowed: true, id: 'ref', path: '/call', payload: {}, verb: 'POST' }] }}
        uid='u'
        widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, initialValues: { name: 'orders-db', storage: { resources: { requests: { cpu: '500m' } }, size: '20Gi' } }, reviewBeforeSubmit: true, schema, submitActionId: 'submit' }}
      />
    </WidgetTransportProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Review →' }))
  await screen.findByRole('heading', { level: 3 })
  return container
}

describe('the Review step, accessibly', () => {
  it('has no axe violations, with defaults shown and hidden', async () => {
    const container = await reviewing()
    const review = container.querySelector('[data-form-review]') as HTMLElement
    const run = () => axe.run(review, { rules: { 'color-contrast': { enabled: false } } })
    expect((await run()).violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(' | ')}`)).toEqual([])
    await userEvent.click(screen.getByText('Hide defaults'))
    expect((await run()).violations.map(({ id }) => id)).toEqual([])
  }, 60_000)

  it('moves focus to the heading when it opens, so a screen reader starts at what replaced the form', async () => {
    await reviewing()
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 3 }))
  })

  it('names each group by its heading, and each Edit by the group it edits', async () => {
    await reviewing()
    expect(screen.getByRole('region', { name: 'Storage' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Edit Storage' })).toBeTruthy()
  })

  it('reaches the Hide defaults / Show defaults switch, the sections map and every Edit with Tab, and works the Edit with the keyboard', async () => {
    const user = userEvent.setup()
    await reviewing()
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('radiogroup', { name: 'Which values to list' }))
    // the map: one button per section
    const map = within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('button')
    expect(map).toHaveLength(3)
    // the switch, then the map, then the Edits: each reached in turn (antd's switch takes more than one stop)
    const visited: Element[] = []
    const edit = screen.getByRole('button', { name: 'Edit Name and location' })
    for (let stops = 0; stops < 8 && document.activeElement !== edit; stops += 1) {
      // eslint-disable-next-line no-await-in-loop -- each Tab depends on where the last one landed
      await user.tab()
      if (document.activeElement) { visited.push(document.activeElement) }
    }
    expect(map.every((button) => visited.includes(button))).toBe(true)
    // between one section's Edit and the next come that section's own controls (the unset line): bounded, in order
    for (const name of ['Edit Name and location', 'Edit General', 'Edit Storage']) {
      const target = screen.getByRole('button', { name })
      for (let stops = 0; stops < 3 && document.activeElement !== target; stops += 1) {
        // eslint-disable-next-line no-await-in-loop -- each Tab depends on where the last one landed
        await user.tab()
      }
      expect(document.activeElement).toBe(target)
    }
    await user.keyboard('{Enter}')
    await waitFor(() => { expect(document.activeElement).toBe(document.getElementById('storage_size')) })
  })

  it('shows a value that was set only by default with the word, not only a colour', async () => {
    await reviewing()
    await act(async () => { await Promise.resolve() })
    expect(screen.getAllByText('default').length).toBeGreaterThan(0)
  })
})
