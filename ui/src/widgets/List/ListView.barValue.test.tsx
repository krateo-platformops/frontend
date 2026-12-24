// @vitest-environment jsdom
/**
 * The value of a bar list row (the bar's `label`) is a number the viewer's language writes: "640.000" in Italian, "640,000" in English; a label that
 * is text ("3 of 4", "75%", "007") stays as the data has it, and so does the title of the label.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))

vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => vi.fn(),
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'

const template: ItemTemplate = { bar: { label: '{count}', percent: '{share}' }, primaryText: '{name}' }
const draw = (items: Record<string, unknown>[]) => render(
  <MemoryRouter>
    <App>
      <ListView itemTemplate={template} items={items} rowKey='name' />
    </App>
  </MemoryRouter>,
).container
const labels = (container: HTMLElement) => Array.from(container.querySelectorAll('[class*="barLabel"]')).map((el) => el.textContent)

describe('a bar list value is written in the viewer\'s number format', () => {
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  it('writes 640000 as 640,000 in English and 640.000 in Italian', async () => {
    const items = [{ count: 640000, name: 'ada', share: 80 }, { count: 47, name: 'bob', share: 5 }, { count: '1280000', name: 'eve', share: 100 }]
    expect(labels(draw(items))).toEqual(['640,000', '47', '1,280,000'])
    cleanup()
    await setLocale('it')
    expect(labels(draw(items))).toEqual(['640.000', '47', '1.280.000'])
  })

  it('CONTROL: a label that is text stays as it is', async () => {
    await setLocale('it')
    const container = draw([{ count: '3 of 4', name: 'a', share: 75 }, { count: '75%', name: 'b', share: 75 }, { count: '007', name: 'c', share: 75 }, { count: '1.5.2', name: 'd', share: 75 }])
    expect(labels(container)).toEqual(['3 of 4', '75%', '007', '1.5.2'])
  })
})
