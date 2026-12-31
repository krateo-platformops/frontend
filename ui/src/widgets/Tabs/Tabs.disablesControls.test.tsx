// @vitest-environment jsdom
/**
 * `disabledOnTabs` (Segmented, Select, Button): a control that sits ABOVE the Tabs is switched off, with its reason, while a
 * listed tab is open, and on again elsewhere. Client-side: the tab is page state (kept out of the widget extras), so choosing
 * a tab makes no request and the address is only replaced. The reason is the catalog message the renderer resolves, with its
 * params, in the viewer's language.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { InsideTabs } from '../../context/openTab'
import { setLocale } from '../../i18n'
import { resolveMessageKeys } from '../../i18n/resolveKeys'
import Button, { type ButtonWidgetData } from '../Button/Button'
import Segmented, { type SegmentedWidgetData } from '../Segmented/Segmented'
import Select, { type SelectWidgetData } from '../Select/Select'

import Tabs, { type TabsWidgetData } from './Tabs'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div data-testid='wr' /> }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
afterEach(async () => {
  cleanup()
  await setLocale('en')
  window.history.replaceState(null, '', '/')
})

const TABS: TabsWidgetData = {
  allowedResources: ['cols'],
  items: [
    { key: 'reconciliation', label: 'Reconciliation', resourceRefId: 'a' },
    { key: 'components', label: 'Components', resourceRefId: 'b' },
  ],
}
// An existing catalog message, so the resolution is the renderer's own (English and Italian).
const REASON_KEY = 'app.shell.user-menu.language-unavailable'
const reasonOf = <T extends object>(data: T): T => resolveMessageKeys({ ...data, disabledOnTabs: ['components'], disabledOnTabsReasonKey: REASON_KEY })

const SEGMENTED: SegmentedWidgetData = { options: [{ value: '1h' }, { value: '24h' }], queryParam: 'range' }
const SELECT: SelectWidgetData = { name: 'pick', options: [{ label: 'One', value: '1' }], placeholder: 'Pick' }
const BUTTON: ButtonWidgetData = { actions: { navigate: [{ id: 'go', path: '/x', type: 'navigate' }] }, clickActionId: 'go', label: 'Go' }

const page = (extra: { button?: ButtonWidgetData; segmented?: SegmentedWidgetData; select?: SelectWidgetData } = {}) => render(
  <MemoryRouter>
    <App>
      <Segmented resourcesRefs={{ items: [] }} uid='seg' widget={{} as never} widgetData={reasonOf(extra.segmented ?? SEGMENTED)} />
      <Select resourcesRefs={{ items: [] }} uid='sel' widget={{} as never} widgetData={reasonOf(extra.select ?? SELECT)} />
      <Button resourcesRefs={{ items: [] }} uid='btn' widget={{} as never} widgetData={reasonOf(extra.button ?? BUTTON)} />
      <Tabs resourcesRefs={{ items: [] }} uid='tabs' widgetData={TABS} />
    </App>
  </MemoryRouter>,
)

const off = () => ({
  button: document.querySelector<HTMLButtonElement>('button.ant-btn')!.disabled,
  segmented: screen.getAllByRole<HTMLInputElement>('radio').every((radio) => radio.disabled),
  select: document.querySelector('.ant-select')!.classList.contains('ant-select-disabled'),
})

describe('disabledOnTabs', () => {
  it('is off on a listed tab and on again elsewhere, for all three controls, with no navigation', () => {
    const pushed = vi.spyOn(window.history, 'pushState')
    page()
    expect(off()).toEqual({ button: false, segmented: false, select: false })

    fireEvent.click(screen.getByRole('tab', { name: 'Components' }))
    expect(off()).toEqual({ button: true, segmented: true, select: true })

    fireEvent.click(screen.getByRole('tab', { name: 'Reconciliation' }))
    expect(off()).toEqual({ button: false, segmented: false, select: false })
    expect(pushed).not.toHaveBeenCalled()
  })

  it('is off from the start when the address already names a listed tab', () => {
    window.history.replaceState(null, '', '/page?tab=components')
    page()
    expect(off()).toEqual({ button: true, segmented: true, select: true })
  })

  it('says why, in the viewer\'s language, on focus', async () => {
    window.history.replaceState(null, '', '/page?tab=components')
    await setLocale('it')
    const { container } = page()
    const stop = container.querySelector('button.ant-btn')!.parentElement!
    expect(stop.tabIndex).toBe(0)
    fireEvent.focus(stop)
    expect((await screen.findAllByText('Le impostazioni personali non sono abilitate su questa piattaforma. Un amministratore può abilitarle.')).length).toBeGreaterThan(0)
  })

  it('tabs inside a tab do not speak for the page: the outer tab stays the open one, also when the inner ones go', () => {
    const INNER: TabsWidgetData = { allowedResources: ['cols'], items: [{ key: 'inner-one', label: 'Inner one', resourceRefId: 'c' }, { key: 'inner-two', label: 'Inner two', resourceRefId: 'd' }] }
    const Body = () => <Tabs resourcesRefs={{ items: [] }} uid='inner' widgetData={INNER} />
    const { rerender } = render(
      <MemoryRouter>
        <App>
          <Segmented resourcesRefs={{ items: [] }} uid='seg' widget={{} as never} widgetData={reasonOf(SEGMENTED)} />
          <InsideTabs.Provider value={false}><Tabs resourcesRefs={{ items: [] }} uid='outer' widgetData={TABS} /></InsideTabs.Provider>
          <InsideTabs.Provider value><Body /></InsideTabs.Provider>
        </App>
      </MemoryRouter>,
    )
    // The inner tabs found one above them (as a tab body does): they publish nothing, so the outer tab's state stands.
    fireEvent.click(screen.getByRole('tab', { name: 'Components' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Inner two' }))
    expect(screen.getAllByRole<HTMLInputElement>('radio').every((radio) => radio.disabled)).toBe(true)
    rerender(
      <MemoryRouter>
        <App>
          <Segmented resourcesRefs={{ items: [] }} uid='seg' widget={{} as never} widgetData={reasonOf(SEGMENTED)} />
          <InsideTabs.Provider value={false}><Tabs resourcesRefs={{ items: [] }} uid='outer' widgetData={TABS} /></InsideTabs.Provider>
        </App>
      </MemoryRouter>,
    )
    expect(screen.getAllByRole<HTMLInputElement>('radio').every((radio) => radio.disabled)).toBe(true)
  })

  it('two Tabs side by side: one going away does not clear the other', () => {
    const OTHER: TabsWidgetData = { allowedResources: ['cols'], items: [{ key: 'other', label: 'Other', resourceRefId: 'e' }] }
    const { rerender } = render(
      <MemoryRouter>
        <App>
          <Segmented resourcesRefs={{ items: [] }} uid='seg' widget={{} as never} widgetData={reasonOf(SEGMENTED)} />
          <Tabs resourcesRefs={{ items: [] }} uid='first' widgetData={TABS} />
          <Tabs resourcesRefs={{ items: [] }} uid='second' widgetData={OTHER} />
        </App>
      </MemoryRouter>,
    )
    // The second published last, so the page's tab is "other": not listed, the control is on.
    expect(screen.getAllByRole<HTMLInputElement>('radio').some((radio) => radio.disabled)).toBe(false)
    rerender(
      <MemoryRouter>
        <App>
          <Segmented resourcesRefs={{ items: [] }} uid='seg' widget={{} as never} widgetData={reasonOf(SEGMENTED)} />
          <Tabs resourcesRefs={{ items: [] }} uid='first' widgetData={TABS} />
        </App>
      </MemoryRouter>,
    )
    // The second went; the first never published over it, and its going must not clear what it did not publish: nothing throws and the state is the first's last word or none.
    fireEvent.click(screen.getByRole('tab', { name: 'Components' }))
    expect(screen.getAllByRole<HTMLInputElement>('radio').every((radio) => radio.disabled)).toBe(true)
  })

  it('CONTROL: a control with no list is never switched off by a tab', () => {
    window.history.replaceState(null, '', '/page?tab=components')
    render(
      <MemoryRouter>
        <App>
          <Segmented resourcesRefs={{ items: [] }} uid='seg' widget={{} as never} widgetData={SEGMENTED} />
          <Tabs resourcesRefs={{ items: [] }} uid='tabs' widgetData={TABS} />
        </App>
      </MemoryRouter>,
    )
    expect(screen.getAllByRole<HTMLInputElement>('radio').some((radio) => radio.disabled)).toBe(false)
  })
})
