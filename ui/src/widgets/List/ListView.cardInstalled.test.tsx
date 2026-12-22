// @vitest-environment jsdom
/**
 * `itemTemplate.cardInstalled` on a card: "Installed here 1.3.0 · update 1.4.0" from the item's own installed and offered versions.
 * Unset, or with no installed version, the card draws what it drew before.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'
import styles from './ListView.module.css'

const items = [
  { installedVersion: '1.3.0', name: 'Updatable', version: '1.4.0' },
  { installedVersion: '1.4.0', name: 'Current', version: '1.4.0' },
  { name: 'Not installed', version: '1.4.0' },
]
const draw = (extra: Partial<ItemTemplate>) => render(
  <MemoryRouter><App><ListView itemTemplate={{ primaryText: '{name}', rowVariant: 'card', ...extra }} items={items} rowKey='cards' /></App></MemoryRouter>,
).container
const lines = (container: HTMLElement) => [...container.querySelectorAll('.ant-list-item')].map((card) => card.querySelector(`.${styles.cardInstalled}`)?.textContent ?? null)

describe('cardInstalled', () => {
  beforeEach(async () => { await setLocale('en') })
  afterEach(cleanup)

  it('unset: no installed line on any card', () => {
    expect(lines(draw({}))).toEqual([null, null, null])
  })

  it('says what is installed, and the update when another version is on offer; nothing where nothing is installed', () => {
    expect(lines(draw({ cardInstalled: { latest: '{version}', version: '{installedVersion}' } }))).toEqual([
      'Installed here 1.3.0 · update 1.4.0',
      'Installed here 1.4.0',
      null,
    ])
  })

  it('without `latest` there is no update half', () => {
    expect(lines(draw({ cardInstalled: { version: '{installedVersion}' } }))[0]).toBe('Installed here 1.3.0')
  })

  it('in the viewer\'s language', async () => {
    await setLocale('it')
    expect(lines(draw({ cardInstalled: { latest: '{version}', version: '{installedVersion}' } }))[0]).toBe('Installato qui 1.3.0 · aggiornamento 1.4.0')
  })
})
