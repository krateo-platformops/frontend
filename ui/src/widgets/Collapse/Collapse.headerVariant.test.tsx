// @vitest-environment jsdom
/**
 * Collapse `headerVariant: link`: the header as a text link, the caret right after the title. Unset (or `default`), antd's own header.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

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

const navigate = vi.fn()
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => navigate,
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))
// A child widget is fetched by reference; here it only has to say it was mounted.
vi.mock('../../components/RefChild', () => ({ default: ({ resourceRefId }: { resourceRefId: string }) => <span data-testid='child'>{resourceRefId}</span> }))

import Collapse, { type CollapseWidgetData } from './Collapse'
import styles from './Collapse.module.css'

afterEach(cleanup)

const draw = (extra: Partial<CollapseWidgetData>) => render(
  <MemoryRouter>
    <App>
      <Collapse
        resourcesRefs={{ items: [] }}
        uid='disclosure'
        widgetData={{ itemTemplate: { primaryText: '{name}' }, items: [{ count: 2, dataSource: [{ name: 'a' }, { name: 'b' }], key: 'more', label: 'Show details' }], ...extra }}
      />
    </App>
  </MemoryRouter>,
).container
const root = (container: HTMLElement) => container.querySelector('.ant-collapse') as HTMLElement

describe('Collapse headerVariant', () => {
  it('link: the link class, the caret at the end of the header, no frame', () => {
    const container = draw({ bordered: true, headerVariant: 'link' })
    expect(root(container).classList.contains(styles.linkHeader)).toBe(true)
    expect(root(container).classList.contains('ant-collapse-icon-placement-end')).toBe(true)
    expect(root(container).classList.contains('ant-collapse-borderless')).toBe(true)
    expect(root(container).classList.contains('ant-collapse-ghost')).toBe(true)
    expect(screen.getByText('Show details').closest('[aria-expanded]')).not.toBeNull()
  })

  it('unset and default: antd\'s header, as before', () => {
    [{}, { headerVariant: 'default' as const }].forEach((extra) => {
      const container = draw(extra)
      expect(root(container).classList.contains(styles.linkHeader)).toBe(false)
      expect(root(container).classList.contains('ant-collapse-icon-placement-end')).toBe(false)
      cleanup()
    })
  })

  it('the stylesheet makes the title a link colour and takes only the room its text needs', () => {
    const sheet = readFileSync(join(__dirname, 'Collapse.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(sheet).toMatch(/\.linkHeader:global\(\.ant-collapse\) > :global\(\.ant-collapse-item\) > :global\(\.ant-collapse-header\)\s*\{[^}]*color:\s*var\(--ant-color-link\);/)
    expect(sheet).toMatch(/> :global\(\.ant-collapse-title\)\s*\{[^}]*flex:\s*none;[^}]*margin-inline-end:\s*0;/)
  })
})
