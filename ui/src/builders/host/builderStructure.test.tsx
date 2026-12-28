// @vitest-environment jsdom
/**
 * THE ALIGNMENT GATE for the builder host (T4, frontend#410): each builder's DOM, state by state,
 * exactly as it was BEFORE the host was extracted.
 *
 * The snapshots in __snapshots__/builderStructure.test.tsx.snap were written against the
 * hand-built BlueprintBuilder.tsx and PageBuilder.tsx (main c85fb6f) and committed before either
 * was touched. After the extraction the same states must produce the same DOM: every element in
 * order, its classes, its ARIA, its inline style (the Portal Builder's `--split`), each button's
 * label and state, the pills, and the Close draft confirm's words. Run WITHOUT `-u`; a diff here is
 * a visual change the host made, not a snapshot to refresh.
 *
 * WHAT IS NORMALISED, and why that loses nothing: element ids (React's useId and rc-* counters,
 * and the useId antd writes into its `css-var-…` class) become id1, id2… in first-seen order, and every attribute that REFERENCES an id is mapped through
 * the same table — so a reference that pointed at a different element would still show. The ids'
 * spelling depends on where a hook sits in the tree, which is exactly what an extraction moves.
 *
 * The pane widths are CSS (the palette's 200px, the side column's 300px); the class names above
 * pin which rules apply, and the rules themselves are read from the stylesheets at the end.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { act, cleanup, render, screen } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createBlueprintGate } from '../../components/Agentiko/blueprintGate'
import { emitDraftChanged } from '../../components/Agentiko/previewDraftChanged'
import { AGENTIKO_DRAFT_RENDER_REQUEST_EVENT, type DraftRenderRequestDetail } from '../../components/Agentiko/previewDraftRender'
import { AGENTIKO_PUBLISH_REQUEST_EVENT, emitPublishResult, type PublishRequestDetail } from '../../components/Agentiko/previewPublishRequest'
import { heldDraftIdentity } from '../../components/Agentiko/publishCompile'
import { createBroadcastingDraftStore, useDraftFileBuses } from '../../components/Agentiko/useDraftFileBuses'
import { graphDouble } from '../../components/DependencyGraph/flowGraphDouble'
import { ConfigContext } from '../../context/ConfigContext'
import { ThemeModeProvider } from '../../context/ThemeModeContext'
import BlueprintBuilder from '../../pages/BlueprintBuilder/BlueprintBuilder'
import {
  answer,
  builderPublishChart,
  hold,
  installAntdShims,
  installScrollShim,
  listen,
  mountWithOwner,
  renderedPayload,
  seededChart,
} from '../../pages/BlueprintBuilder/blueprintTestHarness'
import { emit, mount as mountPage, widgetCr } from '../../pages/PageBuilder/builderTestHarness'
import { preloadBuilders } from '../../test/preloadBuilders'

beforeAll(preloadBuilders)

vi.mock('@ant-design/graphs', () => import('../../components/DependencyGraph/flowGraphDouble'))
vi.mock('@antv/g6-extension-react', () => ({ ReactNode: vi.fn() }))

beforeAll(() => {
  installAntdShims()
  installScrollShim()
})
beforeEach(() => graphDouble.reset())
afterEach(() => {
  cleanup()
  act(() => emitDraftChanged({ files: {}, kind: null }))
})

/** A React useId spelling inside another value — antd's `css-var-_r_k_` class carries one. */
const REACT_ID = /_r_[0-9a-z]+_|«r[0-9a-z]+»|:r[0-9a-z]+:/g

const ID_ATTRS = new Set(['id', 'for', 'aria-describedby', 'aria-labelledby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'data-node-key'])

/** The element tree as indented lines: tag, attributes (ids normalised), and trimmed text. */
const outline = (root: Element): string => {
  const ids = new Map<string, string>()
  const idOf = (raw: string): string => raw.split(/\s+/).filter(Boolean).map((one) => {
    if (!ids.has(one)) { ids.set(one, `id${ids.size + 1}`) }
    return ids.get(one) as string
  })
    .join(' ')
  const lines: string[] = []
  const walk = (node: Node, depth: number) => {
    const pad = '  '.repeat(depth)
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (text) { lines.push(`${pad}"${text}"`) }
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) { return }
    const element = node as Element
    const attrs = [...element.attributes]
      .map((attr) => ({ name: attr.name, value: ID_ATTRS.has(attr.name) ? idOf(attr.value) : attr.value.replace(REACT_ID, (raw) => idOf(raw)) }))
      .sort((left, right) => left.name.localeCompare(right.name))
      .map(({ name, value }) => `${name}="${value}"`)
    lines.push(`${pad}<${element.tagName.toLowerCase()}${attrs.length ? ` ${attrs.join(' ')}` : ''}>`)
    element.childNodes.forEach((child) => walk(child, depth + 1))
  }
  walk(root, 0)
  return lines.join('\n')
}

/** Just the builder: the container's one child. */
const page = (container: HTMLElement) => outline(container.firstElementChild as Element)

/** The Close draft confirm, opened, as the person reads it — then closed again. */
const closeConfirm = (): string => {
  act(() => { screen.getByRole('button', { name: 'Close draft' }).click() })
  const popover = document.querySelector('.ant-popconfirm') as HTMLElement
  const words = [popover.querySelector('.ant-popconfirm-title')?.textContent, ...[...popover.querySelectorAll('button')].map((button) => button.textContent)]
  act(() => { screen.getByRole('button', { name: 'Keep editing' }).click() })
  return words.join(' | ')
}

describe('Blueprint Builder — DOM structure, unchanged by the host', () => {
  it('empty: nothing held', () => {
    const { container } = mountWithOwner()
    expect(page(container)).toMatchSnapshot()
  })

  it('parked: a page draft is held', () => {
    const { container } = mountWithOwner()
    act(() => emitDraftChanged({ files: { 'Chart.yaml': 'x', 'templates/flex.page-x.yaml': 'kind: Flex' }, kind: 'page' }))
    expect(page(container)).toMatchSnapshot()
  })

  it('own: a fresh chart, preview needed, Publish off with its reason', () => {
    const { container } = mountWithOwner()
    hold(seededChart(), { previewed: false })
    expect(page(container)).toMatchSnapshot()
    expect(closeConfirm()).toMatchSnapshot()
  })

  it('own: a chart with lint problems', () => {
    const { container } = mountWithOwner()
    hold(builderPublishChart(), { previewed: false, problems: ['Chart.yaml: version is not semver', 'values.schema.json: no root'] })
    expect(page(container)).toMatchSnapshot()
  })

  it('own: previewing, then rendered — Publish on — then published', () => {
    const renders = listen<DraftRenderRequestDetail>(AGENTIKO_DRAFT_RENDER_REQUEST_EVENT)
    const publishes = listen<PublishRequestDetail>(AGENTIKO_PUBLISH_REQUEST_EVENT)
    const { container } = mountWithOwner()
    const files = seededChart()
    hold(files, { previewed: false })
    act(() => { screen.getByRole('button', { name: 'Preview' }).click() })
    expect(page(container)).toMatchSnapshot('previewing')
    answer({ id: renders.seen[0].id, message: null, outcome: 'rendered', payload: renderedPayload(files, [{ kind: 'ConfigMap', name: 'x', yaml: 'kind: ConfigMap\n' }]) })
    hold(files, { previewed: true })
    expect(page(container)).toMatchSnapshot('rendered')
    act(() => { screen.getByRole('button', { name: 'Publish' }).click() })
    expect(page(container)).toMatchSnapshot('publishing')
    act(() => emitPublishResult({ deepLink: 'https://scm.example/pr/1', denial: null, id: publishes.seen[0].id }))
    expect(page(container)).toMatchSnapshot('published')
    renders.stop()
    publishes.stop()
  })
})

describe('Blueprint Builder — a chart held BEFORE it mounts (review of #427)', () => {
  it('own: held and armed by the provider first, then the builder mounts and replays it', () => {
    const held: { show: () => void; store: ReturnType<typeof createBroadcastingDraftStore> | null; gate: ReturnType<typeof createBlueprintGate> | null } = { gate: null, show: () => undefined, store: null }
    const Page = () => {
      const [gate] = useState(() => createBlueprintGate())
      const [store] = useState(() => createBroadcastingDraftStore(gate))
      const [builder, setBuilder] = useState(false)
      useDraftFileBuses(store, gate, heldDraftIdentity)
      Object.assign(held, { gate, show: () => setBuilder(true), store })
      return builder ? <BlueprintBuilder /> : null
    }
    const { container } = render(
      <AntdApp>
        <MemoryRouter>
          <ConfigContext.Provider value={{ config: { api: { AUTOPILOT_BLUEPRINT_BUILDER_REPO: 'krateo-blueprints/blueprints' } } } as never}>
            <ThemeModeProvider><Page /></ThemeModeProvider>
          </ConfigContext.Provider>
        </MemoryRouter>
      </AntdApp>,
    )
    act(() => { held.store?.set(seededChart(), 'blueprint') })
    act(() => { held.gate?.recordPreview('builder-publish') })
    act(() => { held.show() })
    expect(page(container)).toMatchSnapshot()
  })
})

describe('Page Builder — DOM structure, unchanged by the host', () => {
  it('empty: nothing held', () => {
    const { container } = mountPage()
    expect(page(container)).toMatchSnapshot()
  })

  it('parked: a blueprint draft is held', () => {
    const { container } = mountPage()
    act(() => emitDraftChanged({ files: { 'Chart.yaml': 'apiVersion: v2\nname: nginx-demo\n' }, kind: 'blueprint' }))
    expect(page(container)).toMatchSnapshot()
  })

  it('own: a page held — header actions, split, tree', () => {
    const { container } = mountPage()
    emit({ files: [{ content: widgetCr('Flex', 'page-x', ['card-a']), path: 'flex.page-x.yaml' }, { content: widgetCr('Panel', 'card-a'), path: 'panel.card-a.yaml' }], title: 'x' })
    expect(page(container)).toMatchSnapshot()
    expect(closeConfirm()).toMatchSnapshot()
  })

  it('own: publishing, then a denial', () => {
    const publishes = listen<PublishRequestDetail>(AGENTIKO_PUBLISH_REQUEST_EVENT)
    const { container } = mountPage()
    emit({ files: [{ content: widgetCr('Flex', 'page-x'), path: 'flex.page-x.yaml' }], title: 'x' })
    act(() => { screen.getByRole('button', { name: 'Publish' }).click() })
    expect(page(container)).toMatchSnapshot('publishing')
    act(() => emitPublishResult({ deepLink: null, denial: 'Not published — preview the page first.', id: publishes.seen[0].id }))
    expect(page(container)).toMatchSnapshot('denied')
    publishes.stop()
  })
})

describe('the pane widths the frame classes carry', () => {
  const rule = (file: string, selector: string): string => {
    const css = readFileSync(join(__dirname, '..', '..', 'pages', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((match) => match[1].split(',').map((part) => part.trim()).includes(selector))
      .map((match) => match[2].replace(/\s+/g, ' ').trim())
      .join(' | ')
  }

  it('Blueprint: palette 200px, side 300px', () => {
    expect(rule('BlueprintBuilder/BlueprintBuilder.module.css', '.palettePane')).toMatch(/flex: 0 0 200px/)
    expect(rule('BlueprintBuilder/BlueprintBuilder.module.css', '.side')).toMatchSnapshot()
    expect(rule('BlueprintBuilder/BlueprintBuilder.module.css', '.body')).toMatchSnapshot()
  })

  it('Page: palette, centre split, structure column', () => {
    for (const selector of ['.build', '.palette', '.centre', '.result', '.structure']) {
      expect(rule('PageBuilder/PageBuilder.module.css', selector), selector).toMatchSnapshot(selector)
    }
  })
})
