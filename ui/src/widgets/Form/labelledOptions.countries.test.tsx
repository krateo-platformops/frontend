// @vitest-environment jsdom
/**
 * `format: "iso3166-alpha2"` marks a field that holds country codes: the names come from the browser
 * in the active locale (Intl.DisplayNames), the options are sorted by them, the submitted value stays
 * the code, and the schema's own title is the fallback. A field without the marker is untouched.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n/locale'

import { labelledOptionsOf } from './labelledOptions'
import { presentationControlFor } from './presentationControls'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  vi.stubGlobal('ResizeObserver', class {
    disconnect = noop
    observe = noop
    unobserve = noop
  })
})
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

const COUNTRIES = [['US', 'United States'], ['DE', 'Germany'], ['FR', 'France'], ['IT', 'Italy']]
const country = (extra: Record<string, unknown> = {}): JSONSchema4 => ({
  enum: COUNTRIES.map(([code]) => code),
  format: 'iso3166-alpha2',
  oneOf: COUNTRIES.map(([code, title]) => ({ const: code, title })),
  type: 'string',
  ...extra,
})
const labels = (node: JSONSchema4) => labelledOptionsOf(node)?.map((option) => option.label)

describe('country names follow the locale', () => {
  it('Italian: names from the browser, values still the codes, sorted by the Italian names', async () => {
    await setLocale('it')
    const options = labelledOptionsOf(country())!
    expect(options.find((option) => option.value === 'DE')?.label).toBe('Germania')
    expect(options.find((option) => option.value === 'US')?.label).toBe('Stati Uniti')
    expect(options.map((option) => option.value)).toEqual(['FR', 'DE', 'IT', 'US'])
  })

  it('English: names and order follow English', () => {
    expect(labels(country())).toEqual(['France', 'Germany', 'Italy', 'United States'])
  })

  it('an unknown code falls back to the schema title, else to the code', async () => {
    await setLocale('it')
    const node = country({ enum: ['DE', 'XX', 'ZZ'], oneOf: [{ const: 'DE', title: 'Germany' }, { const: 'XX', title: 'Elbonia' }, { const: 'ZZ' }] })
    const byValue = Object.fromEntries(labelledOptionsOf(node)!.map((option) => [option.value, option.label]))
    expect(byValue).toEqual({ DE: 'Germania', XX: 'Elbonia', ZZ: 'ZZ' })
  })

  it('a code that is not a region code does not break the list', () => {
    const node = country({ enum: ['DE', '12'], oneOf: [{ const: 'DE', title: 'Germany' }, { const: '12', title: 'Twelve' }] })
    expect(labels(node)).toEqual(['Germany', 'Twelve'])
  })

  it('an enum of codes alone is a country choice too', async () => {
    await setLocale('it')
    expect(labels({ enum: ['US', 'DE'], format: 'iso3166-alpha2', type: 'string' })).toEqual(['Germania', 'Stati Uniti'])
  })

  it('without the marker nothing changes: the schema titles, in the schema order', async () => {
    await setLocale('it')
    const node: JSONSchema4 = { ...country() }
    delete node.format
    expect(labels(node)).toEqual(['United States', 'Germany', 'France', 'Italy'])
    expect(labelledOptionsOf({ enum: ['DE'], type: 'string' })).toBeUndefined()
  })
})

describe('the Select', () => {
  it('searches the localized name and stores the code', async () => {
    await setLocale('it')
    const changed = vi.fn()
    const { container } = render(<Form onValuesChange={changed}><Form.Item name='country'>{presentationControlFor(country()) as React.ReactElement}</Form.Item></Form>)
    const input = container.querySelector('input')!
    fireEvent.mouseDown(input)
    fireEvent.change(input, { target: { value: 'germ' } })
    const option = await screen.findByText('Germania')
    expect(screen.queryByText('Francia')).toBeNull()
    fireEvent.click(option.closest('.ant-select-item-option') ?? option)
    await waitFor(() => { expect(changed).toHaveBeenCalled() })
    expect(changed.mock.calls[0][0]).toEqual({ country: 'DE' })
  })
})
