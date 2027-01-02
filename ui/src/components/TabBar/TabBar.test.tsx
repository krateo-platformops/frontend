// @vitest-environment jsdom
/**
 * axe `aria-required-children` (critical) wherever tabs overflow their bar: antd draws its "…" button INSIDE the
 * `role=tablist` element. TabBar takes it out of the accessibility tree and the Tab order, and every tab bar of the
 * app is a TabBar, the builders' dialogs and the preview among them.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import { PreviewContent } from '../Agentiko/previewSurface'

import TabBar from './TabBar'

vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })

const SRC = join(__dirname, '..', '..')
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) { return sources(path) }
  return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : []
})
/** Does this source import antd's `Tabs` component (not only its types), under any local name? */
const importsAntdTabs = (source: string): boolean =>
  [...source.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from\s+'antd'/g)]
    .some(([, typeOnly, names]) => !typeOnly && names.split(',').some((name) => /^Tabs(\s+as\s+\w+)?$/.test(name.trim())))

const expectOnlyTabs = (container: HTMLElement) => {
  const more = container.querySelector('button[aria-haspopup="listbox"]')
  expect(more, 'rc-tabs no longer renders its overflow button: the TabBar patch needs replacing').not.toBeNull()
  expect(more?.id, 'the button is no longer named <id>-more: TabBar cannot find it').toMatch(/-more$/)
  expect(more?.getAttribute('aria-hidden')).toBe('true')
  expect(more?.getAttribute('tabindex')).toBe('-1')
  expect(within(screen.getByRole('tablist')).queryByRole('button')).toBeNull()
}

afterEach(cleanup)

describe('every tab bar: the overflow button is not a child of the tablist', () => {
  it('TabBar', () => {
    const { container } = render(<TabBar items={['One', 'Two', 'Three'].map((label) => ({ children: label, key: label, label }))} />)
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    expectOnlyTabs(container)
  })

  it('the draft preview', () => {
    const { container } = render(<ThemeModeProvider><PreviewContent editVerdicts={null} onVerdicts={vi.fn()} payload={{ files: [{ content: 'a: 1', path: 'values.yaml' }], objects: [{ kind: 'Panel', yaml: 'kind: Panel' }], title: 'Draft' }} /></ThemeModeProvider>)
    expectOnlyTabs(container)
  })

  it('no file draws antd’s Tabs directly', () => {
    const direct = sources(SRC).filter((path) => importsAntdTabs(readFileSync(path, 'utf8'))).map((path) => path.slice(SRC.length + 1))
    expect(direct).toEqual([join('components', 'TabBar', 'TabBar.tsx')])
  })

  it('the source check sees a direct use (planted), and lets a type import be', () => {
    expect(importsAntdTabs("import { Alert, Tabs } from 'antd'")).toBe(true)
    expect(importsAntdTabs("import { Tabs as AntdTabs } from 'antd'")).toBe(true)
    expect(importsAntdTabs("import type { TabsProps } from 'antd'")).toBe(false)
  })
})
