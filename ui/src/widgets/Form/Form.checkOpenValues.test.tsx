// @vitest-environment jsdom
/**
 * The values a form opens with are checked when it opens: a wrong one is marked at once with the words the
 * field gives when edited, and the action bar counts it instead of saying all is filled. A field with no
 * value stays calm until it is touched. The same holds for an edit form and for values that arrive late.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))
vi.mock('antd/es/app/useApp', async () => {
  const { vi: hoistedVi } = await import('vitest')
  return { default: () => ({ message: {}, modal: {}, notification: { error: hoistedVi.fn(), info: hoistedVi.fn(), success: hoistedVi.fn() } }) }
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
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const SCHEMA = {
  type: 'object',
  required: ['image', 'name'],
  properties: {
    name: { title: 'Name', type: 'string', pattern: '^[a-z]([-a-z0-9]*[a-z0-9])?$' },
    image: { title: 'Image', type: 'string' },
    hosts: { title: 'Hosts', type: 'array', items: { type: 'object', properties: { host: { title: 'Host', type: 'string', pattern: '^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$' } } } },
    replicas: { title: 'Replicas', type: 'integer', minimum: 1 },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const widgetData = (initialValues: Record<string, unknown>): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues,
  schema: SCHEMA,
  submitActionId: 'submit',
})
const element = (data: FormWidgetData) => <Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />
const status = () => document.querySelector<HTMLElement>('[data-form-attention]')?.textContent ?? ''
const errors = () => [...document.querySelectorAll('.ant-form-item-explain-error')].map((node) => node.textContent)
const WRONG = { hosts: [{ host: 'ok.example.com' }, { host: 'Bad Host' }], image: 'nginx', name: 'Bad Name', replicas: 0 }

describe('values already in the form when it opens', () => {
  it('three wrong values are marked at once and the bar counts them; it never says all is filled', async () => {
    render(element(widgetData(WRONG)))
    await waitFor(() => { expect(status()).toContain('3 fields need attention') })
    expect(status()).not.toMatch(/filled/i)
    await waitFor(() => { expect(errors().some((text) => text?.includes('Use lowercase letters, digits and dashes, starting with a letter'))).toBe(true) })
  })

  it('a name that starts with a digit is told to start with a letter, in words, not as a pattern', async () => {
    render(element(widgetData({ image: 'nginx', name: '1abc' })))
    await waitFor(() => { expect(errors()).toEqual(['Use lowercase letters, digits and dashes, starting with a letter and ending with a letter or digit, like my-app.']) })
  })

  it('an empty required field stays calm until it is touched', async () => {
    render(element(widgetData({ hosts: [{ host: 'bad host' }] })))
    await waitFor(() => { expect(status()).toContain('1 field needs attention') })
    expect(status()).not.toContain('Name')
    expect(status()).not.toContain('Image')
    expect(errors().some((text) => text?.includes('Required'))).toBe(false)
  })

  it('correct values leave the bar as it was', async () => {
    render(element(widgetData({ hosts: [{ host: 'a.example.com' }], image: 'nginx', name: 'web', replicas: 2 })))
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(errors()).toEqual([])
    expect(status()).not.toContain('need attention')
  })

  it('values that arrive after the form is drawn are checked when they arrive', async () => {
    const { rerender } = render(element(widgetData({})))
    expect(errors()).toEqual([])
    rerender(element(widgetData(WRONG)))
    await waitFor(() => { expect(status()).toContain('3 fields need attention') })
  })

  it('values that arrive after somebody has typed are not checked over what they typed', async () => {
    const { rerender } = render(element(widgetData({})))
    fireEvent.change(document.querySelector<HTMLElement>('[id$="__image"]') as HTMLInputElement, { target: { value: 'nginx' } })
    rerender(element(widgetData(WRONG)))
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(status()).not.toContain('3 fields need attention')
  })
  describe('a value that is right is not marked green until somebody has touched the field', () => {
    const green = () => document.querySelectorAll('.ant-form-item-feedback-icon-success').length
    const GOOD = { hosts: [{ host: 'a.example.com' }], image: 'nginx', name: 'web', replicas: 2 }
    const withFeedback = (initialValues: Record<string, unknown>, hasFeedback?: 'none' | 'rules'): FormWidgetData => ({ ...widgetData(initialValues), ...(hasFeedback ? { hasFeedback } : {}) })

    for (const mode of [undefined, 'rules', 'none'] as const) {
      it(`values the form opens with show no green check (hasFeedback ${mode ?? 'unset'})`, async () => {
        render(element(withFeedback(GOOD, mode)))
        await new Promise((resolve) => { setTimeout(resolve, 50) })
        expect(green()).toBe(0)
      })

      it(`a right value beside a wrong one shows no green check, the wrong one is marked (hasFeedback ${mode ?? 'unset'})`, async () => {
        render(element(withFeedback({ image: 'nginx', name: 'Bad Name' }, mode)))
        await waitFor(() => { expect(status()).toContain('1 field needs attention') })
        expect(green()).toBe(0)
      })

      it(`values that arrive late show no green check (hasFeedback ${mode ?? 'unset'})`, async () => {
        const { rerender } = render(element(withFeedback({}, mode)))
        rerender(element(withFeedback(GOOD, mode)))
        await new Promise((resolve) => { setTimeout(resolve, 50) })
        expect(green()).toBe(0)
      })
    }

    it('the check appears once the person has touched the field', async () => {
      render(element(withFeedback(GOOD)))
      await new Promise((resolve) => { setTimeout(resolve, 50) })
      fireEvent.change(document.querySelector<HTMLElement>('[id$="__image"]') as HTMLInputElement, { target: { value: 'nginx2' } })
      await waitFor(() => { expect(green()).toBeGreaterThan(0) })
    })
  })
})
