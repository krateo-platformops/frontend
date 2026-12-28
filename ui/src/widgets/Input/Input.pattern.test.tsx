// @vitest-environment jsdom
/** Input `pattern` and `patternMessage`: what is typed must match; an empty field passes; the refusal says the rule in the person's language. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { i18n, resolveMessageKeys } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'

import Input, { type InputWidgetData } from './Input'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => { cleanup() })

const HTTPS = '^https://[^\\s]+$'
const SENTENCE = 'Use an address that starts with https://.'

const field = (widgetData: Partial<InputWidgetData>) => <Input {...({ uid: 'u', widgetData: { label: 'Logo address', name: 'logoAddress', ...widgetData } } as unknown as WidgetProps<InputWidgetData>)} />

const inForm = (widgetData: Partial<InputWidgetData>, onFinish: (values: unknown) => void = () => undefined) => (
  <MemoryRouter>
    <Form onFinish={onFinish}>
      {field(widgetData)}
      <button type='submit'>Send</button>
    </Form>
  </MemoryRouter>
)

const type = (text: string) => { fireEvent.change(screen.getByLabelText('Logo address'), { target: { value: text } }) }
const send = () => { fireEvent.click(screen.getByRole('button', { name: 'Send' })) }

describe('Input pattern', () => {
  it('a value that matches is accepted and submitted', async () => {
    const seen: unknown[] = []
    render(inForm({ pattern: HTTPS, patternMessage: SENTENCE }, (values) => { seen.push(values) }))
    type('https://cdn.example.com/logo.svg')
    send()
    await waitFor(() => { expect(seen).toEqual([{ logoAddress: 'https://cdn.example.com/logo.svg' }]) })
    expect(screen.queryByText(SENTENCE)).toBeNull()
  })

  it('a value that does not match is refused with the message, and nothing is submitted', async () => {
    const seen: unknown[] = []
    render(inForm({ pattern: HTTPS, patternMessage: SENTENCE }, (values) => { seen.push(values) }))
    type('http://cdn.example.com/logo.svg')
    send()
    expect(await screen.findByText(SENTENCE)).toBeTruthy()
    expect(seen).toEqual([])
  })

  it('an empty field passes: the pattern is not a requirement', async () => {
    const seen: unknown[] = []
    render(inForm({ pattern: HTTPS, patternMessage: SENTENCE }, (values) => { seen.push(values) }))
    send()
    await waitFor(() => { expect(seen).toHaveLength(1) })
    expect(screen.queryByText(SENTENCE)).toBeNull()
  })

  it('without patternMessage the refusal says to check the format, and never shows the expression', async () => {
    render(inForm({ pattern: HTTPS }))
    type('ftp://x')
    send()
    expect(await screen.findByText('Check the format of this value.')).toBeTruthy()
    expect(screen.queryByText((content) => content.includes(HTTPS))).toBeNull()
  })

  it('the Unicode flag is on: a letter outside ASCII is one character for a property escape', async () => {
    const seen: unknown[] = []
    render(inForm({ pattern: '^\\p{L}+$' }, (values) => { seen.push(values) }))
    type('Città')
    send()
    await waitFor(() => { expect(seen).toHaveLength(1) })
  })

  it('an expression the browser cannot compile is ignored, not a crash', async () => {
    const seen: unknown[] = []
    render(inForm({ pattern: '(' }, (values) => { seen.push(values) }))
    type('anything')
    send()
    await waitFor(() => { expect(seen).toHaveLength(1) })
  })

  it('CONTROL: without a pattern any value is accepted', async () => {
    const seen: unknown[] = []
    render(inForm({}, (values) => { seen.push(values) }))
    type('http://x')
    send()
    await waitFor(() => { expect(seen).toHaveLength(1) })
  })
})

describe('Input patternMessageKey: the refusal is in the person\'s language', () => {
  beforeEach(() => {
    i18n.addResources('en', 'translation', { 'test.pattern.https': 'Use an address that starts with https://.' })
    i18n.addResources('it', 'translation', { 'test.pattern.https': 'Usa un indirizzo che inizia con https://.' })
  })
  afterEach(async () => {
    i18n.removeResourceBundle('en', 'translation')
    i18n.removeResourceBundle('it', 'translation')
    await i18n.changeLanguage('en')
  })

  it.each([['en', 'Use an address that starts with https://.'], ['it', 'Usa un indirizzo che inizia con https://.']])('%s: the key wins over the literal', async (lang, sentence) => {
    await i18n.changeLanguage(lang)
    const resolved = resolveMessageKeys({ label: 'Logo address', name: 'logoAddress', pattern: HTTPS, patternMessage: 'literal fallback', patternMessageKey: 'test.pattern.https' })
    expect(resolved).not.toHaveProperty('patternMessageKey')
    render(inForm(resolved as Partial<InputWidgetData>))
    type('http://x')
    send()
    expect(await screen.findByText(sentence)).toBeTruthy()
  })
})
