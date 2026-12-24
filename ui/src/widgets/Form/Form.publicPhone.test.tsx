// @vitest-environment jsdom
/**
 * Public form and phone (mockup "Public form and phone"): a public form with no sections pairs its
 * short fields (first and last name) inside a container of its own, so a narrow card or a phone is
 * one column; on a phone the outline is a select that says "Section 2 of 3".
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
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
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const PUBLIC = {
  type: 'object',
  properties: {
    firstName: { type: 'string', title: 'First name' },
    lastName: { type: 'string', title: 'Last name' },
    email: { type: 'string', title: 'Email' },
  },
}
const SECTIONED = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    database: { type: 'object', properties: { dbName: { type: 'string' } } },
    resources: { type: 'object', properties: { cpu: { type: 'string' } } },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const open = (schema: object) => render(
  <Form
    resourcesRefs={{ items: [] }}
    uid='u'
    widgetData={{ actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }, schema, submitActionId: 'submit' } as FormWidgetData}
  />,
).container

const css = readFileSync(join(__dirname, 'Form.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('a form with no sections', () => {
  it('pairs first and last name, inside the container the narrow-card rule measures', () => {
    const container = open(PUBLIC)
    const row = container.querySelector('[class*="pairRow"]') as HTMLElement
    expect([...row.querySelectorAll('input')].map((input) => input.id.replace(/^.*?__/, ''))).toEqual(['firstName', 'lastName'])
    expect(row.closest('[class*="secFields"]')).not.toBeNull()
    expect(css).toMatch(/\.secFields\s*\{[^}]*container-type:\s*inline-size;/)
    expect(css).toMatch(/@container \(width < 480px\)\s*\{\s*\.pairRow\s*\{\s*grid-template-columns:\s*minmax\(0, 1fr\);/)
  })
})

describe('the phone outline', () => {
  it('is a select that names the section in view and its place in the list', () => {
    open(SECTIONED)
    expect(screen.getAllByRole('combobox', { name: 'Sections' }).length).toBe(1)
    expect(screen.getByText('Section 1 of 3')).toBeTruthy()
  })
})
