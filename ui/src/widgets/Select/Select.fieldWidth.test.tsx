// @vitest-environment jsdom
/**
 * The multiple Select's field is as wide as the value chosen in it (a long label wrapped to two lines inside its pill, or was clipped by the
 * next field at a fixed 170px), and stays 170px with nothing chosen. The pill itself never wraps (Select.module.css, read here as text:
 * jsdom applies no stylesheet; e2e/selectFieldWidth.spec.ts looks at the real thing).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { act, cleanup, render } from '@testing-library/react'
import { App as AntdApp, Form } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Select, { type SelectWidgetData } from './Select'

vi.stubGlobal('ResizeObserver', class {
  constructor(private readonly callback: ResizeObserverCallback) {}
  disconnect = vi.fn()
  observe = (target: Element) => { queueMicrotask(() => this.callback([{ target } as ResizeObserverEntry], this)) }
  unobserve = vi.fn()
})
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 400 })
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))

afterEach(cleanup)

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })

const LONG = 'Senza valore, assegnato a un team'
const widgetData: SelectWidgetData = {
  label: 'Owner',
  mode: 'multiple',
  name: 'owner',
  options: [{ label: 'Alice', value: 'alice' }, { label: LONG, value: 'none' }],
  placeholder: 'All owners',
  queryParam: 'owner',
}

const fieldWidth = async (entry: string, data: SelectWidgetData = widgetData) => {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AntdApp>
        <Form>
          <Select resourcesRefs={{ items: [] }} uid='field-width' widgetData={data} />
        </Form>
      </AntdApp>
    </MemoryRouter>,
  )
  await settle()
  return (document.querySelector('.ant-select') as HTMLElement).style.width
}

describe('the multiple Select field width', () => {
  it('is 170px with nothing chosen', async () => {
    expect(await fieldWidth('/x')).toBe('170px')
  })

  it('is wider than 170px once a long label is chosen, and never beyond the row', async () => {
    const width = await fieldWidth('/x?owner=none')
    expect(parseInt(width, 10)).toBe(Math.ceil(LONG.length * 7.4 + 34 + 40))
    expect((document.querySelector('.ant-select') as HTMLElement).style.maxWidth).toBe('100%')
  })

  it('draws the chosen value in a pill', async () => {
    await fieldWidth('/x?owner=none')
    expect(document.querySelector('[class*="ptag"]')?.textContent).toContain(LONG)
  })
})

describe('the field with nothing chosen', () => {
  it('is wide enough for its own placeholder, so the first words a person reads are not cut', async () => {
    const placeholder = 'Tutti i responsabili assegnati al team'
    expect(parseInt(await fieldWidth('/x', { ...widgetData, placeholder }), 10)).toBe(Math.ceil(placeholder.length * 7.4 + 40))
  })
})

describe('the chosen pill', () => {
  it('never wraps its words', () => {
    const css = readFileSync(join(__dirname, 'Select.module.css'), 'utf8')
    const rule = /^\.ptag \{([^}]*)\}/m.exec(css)?.[1] ?? ''
    expect(rule).toMatch(/white-space:\s*nowrap/)
  })
})
