// @vitest-environment jsdom
/**
 * A single Select standing alone on a page (no Form around it: the group-by picker of a costs tab) is a combobox that has a name, as the
 * multiple one has: the label, else the placeholder, else the field's name. Without it a screen reader meets an unnamed control.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { SelectWidgetData } from './Select'
import Select from './Select'

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})

const data = (over: Record<string, unknown>) => ({
  name: 'groupBy',
  options: [{ label: 'None', value: 'none' }, { label: 'Env', value: 'env' }],
  queryParam: 'groupBy',
  ...over,
}) as unknown as SelectWidgetData

const show = (over: Record<string, unknown>) => render(
  <MemoryRouter initialEntries={['/costs']}>
    <Select resourcesRefs={{ items: [] }} uid='s' widget={{} as never} widgetData={data(over)} />
  </MemoryRouter>,
)

afterEach(() => { cleanup() })

describe('the name of a single Select', () => {
  it('is its label', () => {
    show({ label: 'Group by tag', placeholder: 'None' })
    expect(screen.getByRole('combobox', { name: 'Group by tag' })).toBeTruthy()
  })

  it('is its placeholder when it has no label, else its field name', () => {
    show({ placeholder: 'None' })
    expect(screen.getByRole('combobox', { name: 'None' })).toBeTruthy()
    cleanup()
    show({})
    expect(screen.getByRole('combobox', { name: 'groupBy' })).toBeTruthy()
  })
})
