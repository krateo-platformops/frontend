// @vitest-environment jsdom
/**
 * ADAPT, NEVER CLIP, mounted: the architecture FlowChart measures its box and hands G6 the gap, the
 * card and the zoom `architectureFit` decides — and paints portal#310's fade only when, past the type
 * floor, the graph still runs past the box. The decision itself is architectureFit.test.ts; this is
 * the wiring, on builder-publish's four-rank chain (V1B).
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { graphDouble } from '../../components/DependencyGraph/flowGraphDouble'

import { V1B } from './__fixtures__/architecture'
import FlowChart from './FlowChart'

vi.mock('@ant-design/graphs', () => import('../../components/DependencyGraph/flowGraphDouble'))
vi.mock('@antv/g6-extension-react', () => ({ ReactNode: vi.fn() }))

const REFS = { items: [] }

type Drawn = { layout: { ranksep: number }; node: { style: { size: [number, number] } } }

let width = 0
/** jsdom lays nothing out: the box reports what the composition page gives it, 360px tall. */
const sizeTheBox = (to: number) => {
  width = to
}

/** Every ResizeObserver callback mounted, so a test can resize the box the way the browser does. */
const observers: (() => void)[] = []
const resize = (to: number) => {
  sizeTheBox(to)
  act(() => { observers.forEach((notify) => notify()) })
}

beforeEach(() => {
  graphDouble.reset()
  observers.length = 0
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
  // The box is as tall as the variable FlowChart sets on it (a CSS rule in the browser); 360px until it is set.
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function height(this: HTMLElement) { return parseInt(this.style.getPropertyValue('--architecture-height'), 10) || 360 })
  vi.stubGlobal('ResizeObserver', class {
    constructor(notify: () => void) { observers.push(notify) }
    disconnect = vi.fn()
    observe = vi.fn()
    unobserve = vi.fn()
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  width = 0
})

const draw = (extra: Record<string, unknown> = {}) =>
  render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: V1B, variant: 'architecture', ...extra }} />)

const box = () => screen.getByTestId('architecture-graph-box')
const drawn = () => graphDouble.last() as unknown as Drawn
const cards = () => screen.getAllByRole('group').map((card) => card.dataset.density ?? 'regular')

describe('the fade is the last resort', () => {
  it('1179px (a 1456px window): the regular card with its gaps closed to 56px, and no fade', () => {
    sizeTheBox(1179)
    draw()
    expect(drawn().layout.ranksep).toBe(56)
    expect(drawn().node.style.size).toEqual([240, 84])
    expect(box().dataset.overflows).toBeUndefined()
  })

  it('1000px (a 1280px window): the compact card, and no fade', () => {
    sizeTheBox(1000)
    draw()
    expect(drawn().node.style.size).toEqual([180, 56])
    expect(new Set(cards())).toEqual(new Set(['compact']))
    expect(box().dataset.overflows).toBeUndefined()
  })

  it('760px: past the floor (the compact card cannot shrink under its 12px detail line), so the fade', () => {
    sizeTheBox(760)
    draw()
    expect(drawn().node.style.size).toEqual([180, 56])
    expect(box().dataset.overflows).toBe('true')
  })

  it('a box wide enough for the design draws it as designed: C19\'s gap, and no fade', () => {
    // 4 × 240 + 3 × 160 = 1440, plus 16px either side.
    sizeTheBox(1472)
    draw()
    expect(drawn().layout.ranksep).toBe(160)
    expect(box().dataset.overflows).toBeUndefined()
  })

  it('CONTROL: an explicit regular is the author\'s floor — at 1000px it closes its gaps, stays regular, and fades', () => {
    sizeTheBox(1000)
    draw({ density: 'regular' })
    expect(drawn().node.style.size).toEqual([240, 84])
    expect(drawn().layout.ranksep).toBe(56)
    expect(box().dataset.overflows).toBe('true')
  })

  it('places at zoom 1: today\'s floor never scales a card', async () => {
    sizeTheBox(760)
    draw()
    await vi.waitFor(() => expect(graphDouble.viewport).toContain('fitCenter'))
    expect(graphDouble.viewport.filter((call) => call.startsWith('zoomTo'))).toEqual(['zoomTo 1'])
  })
})

describe('recomputed when the box is resized', () => {
  it('follows the box both ways: regular → compact → overflow → regular again', () => {
    sizeTheBox(1472)
    draw()
    expect(drawn().layout.ranksep).toBe(160)
    resize(1000)
    expect(drawn().node.style.size).toEqual([180, 56])
    expect(box().dataset.overflows).toBeUndefined()
    resize(700)
    expect(box().dataset.overflows).toBe('true')
    resize(1179)
    expect(drawn().node.style.size).toEqual([240, 84])
    expect(drawn().layout.ranksep).toBe(56)
    expect(box().dataset.overflows).toBeUndefined()
  })

  it('a resize that keeps the same gap hands G6 nothing new: no re-layout', () => {
    sizeTheBox(1179)
    draw()
    const renders = graphDouble.renders.length
    resize(1180)
    expect(graphDouble.renders.length).toBe(renders)
  })

  it('the graph is created once, already adapted — never at true size first', () => {
    sizeTheBox(1000)
    draw()
    expect(graphDouble.renders.map((options) => (options as unknown as Drawn).node.style.size)).toEqual([[180, 56]])
  })
})

describe('LR: the box is as tall as the drawing', () => {
  const height = () => box().style.getPropertyValue('--architecture-height')
  const node = (uid: string, parents: string[] = []) => ({ detail: '', kind: 'Agent', name: uid, parentRefs: parents.map((parent) => ({ uid: parent })), state: 'done' as const, uid })

  it('builder-publish: the row, one arc of headroom, and the 16px margins — not a fixed 360px', () => {
    // 26 (one arc: 24px rise + 2px stroke) + 84 (the card) + 2 × 16.
    sizeTheBox(1400)
    draw()
    expect(height()).toBe('142px')
  })

  it('…and the compact card\'s, when the box needs it: 26 + 56 + 32', () => {
    sizeTheBox(1000)
    draw()
    expect(height()).toBe('114px')
  })

  it('a single node: one card and the margins', () => {
    sizeTheBox(1400)
    render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: [node('only')], variant: 'architecture' }} />)
    expect(height()).toBe('116px')
  })

  it('a fan-out of twelve: every branch row is inside the box — 12 × 84 + 11 × 32 + 32', () => {
    sizeTheBox(1400)
    const fan = [node('portal'), ...Array.from({ length: 12 }, (_, index) => node(`agent-${index}`, ['portal']))]
    render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: fan, variant: 'architecture' }} />)
    expect(height()).toBe('1392px')
  })

  it('TB is as tall as its drawing too, not a fixed 360px', () => {
    sizeTheBox(415)
    draw({ density: 'compact', direction: 'TB' })
    expect(height()).toBe('352px')
  })

  it('a three-node chain in TB shows all three cards: the box holds three rows, and no fade', () => {
    sizeTheBox(415)
    const chain = [node('svc'), node('dep', ['svc']), node('cm', ['dep'])]
    render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: chain, density: 'regular', direction: 'TB', variant: 'architecture' }} />)
    resize(415)
    // Three 84px cards, two 56px+ gaps and the 16px margins: past the three cards alone, which is what 360px cut at the third.
    expect(parseInt(height(), 10)).toBeGreaterThanOrEqual(3 * 84 + 2 * 16)
    expect(box().dataset.overflowsBelow).toBeUndefined()
  })

  it('a deep TB chain stops growing at eight ranks, and what is past it sits under the fade', () => {
    sizeTheBox(415)
    const ids = Array.from({ length: 14 }, (_, index) => `n${index}`)
    const chain = ids.map((id, index) => node(id, index ? [ids[index - 1]] : []))
    render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: chain, density: 'regular', direction: 'TB', variant: 'architecture' }} />)
    resize(415)
    const eight = ids.slice(0, 8).map((id, index) => node(id, index ? [ids[index - 1]] : []))
    const deep = parseInt(height(), 10)
    expect(box().dataset.overflowsBelow).toBe('true')
    cleanup()
    render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: eight, density: 'regular', direction: 'TB', variant: 'architecture' }} />)
    expect(deep).toBe(parseInt(height(), 10))
  })
})

describe('a graph with no edges wraps into rows', () => {
  const height = () => box().style.getPropertyValue('--architecture-height')
  /** The services of a trace in which no span calls into another service: six nodes, no edges. */
  const services = Array.from({ length: 6 }, (_, index) => ({ detail: '10 spans', kind: 'Service', name: `service-${index}`, parentRefs: [], state: 'done' as const, uid: `svc:${index}` }))
  const drawSet = (extra: Record<string, unknown> = {}) =>
    render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: services, direction: 'TB', variant: 'architecture', ...extra }} />)
  type Wrapped = { layout: { positions: Record<string, [number, number]> } }

  it('the trace page\'s ~390px column: one row of six was 1,190px and cut; now rows, and nothing past the box', () => {
    sizeTheBox(388)
    drawSet({ density: 'compact' })
    const { positions } = (graphDouble.last() as unknown as Wrapped).layout
    const xs = new Set(Object.values(positions).map(([x]) => x))
    expect(xs.size, 'the cards are in a column the box holds, not in a row of six').toBe(1)
    expect(new Set(Object.values(positions).map(([, y]) => y)).size).toBe(6)
    expect(box().dataset.overflows, 'wrapped, nothing runs past the box: no scroll').toBeUndefined()
  })

  it('the box is as tall as the rows: 6 × 56 + 5 × 16 + 2 × 16', () => {
    sizeTheBox(388)
    drawSet({ density: 'compact' })
    expect(height()).toBe('448px')
  })

  it('a wider box holds more across: three compact cards, then the next row', () => {
    sizeTheBox(620)
    drawSet({ density: 'compact' })
    const { positions } = (graphDouble.last() as unknown as Wrapped).layout
    expect(new Set(Object.values(positions).map(([x]) => x)).size).toBe(3)
    expect(height()).toBe('160px')
  })

  it('CONTROL: a row that fits the box is not wrapped (the layered layout, as before)', () => {
    sizeTheBox(1400)
    drawSet({ density: 'compact' })
    expect((graphDouble.last() as unknown as Wrapped).layout.positions).toBeUndefined()
    expect(height()).toBe('88px')
  })

  it('CONTROL: a graph with an edge keeps its layout however narrow the box', () => {
    sizeTheBox(388)
    render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: [services[0], { ...services[1], parentRefs: [{ uid: 'svc:0' }] }, services[2]], density: 'compact', direction: 'TB', variant: 'architecture' }} />)
    expect((graphDouble.last() as unknown as Wrapped).layout.positions).toBeUndefined()
  })
})
