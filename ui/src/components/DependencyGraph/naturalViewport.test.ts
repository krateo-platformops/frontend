/**
 * The true-size placement, against a fake viewport: a graph's content box in canvas coordinates, the
 * box it is drawn in, and a camera that only translates (zoom is pinned at 1 by the first call). The
 * real G6 behaviour — cards measured at 156×72 in Chromium — is what this arithmetic was checked
 * against; this pins the arithmetic.
 */
import { describe, expect, it } from 'vitest'

import { NATURAL_PADDING, placeAtNaturalSize, revealOffset, type NaturalViewportGraph } from './naturalViewport'

/**
 * A camera over content spanning [x0, x1] × [y0, y1], in a box of `size`, centred by fitCenter. The camera looks at `focus`
 * (canvas coordinates) at `scale`: a canvas point stands at the box's middle plus its distance from the focus, times the zoom.
 */
const viewport = (content: [number, number, number, number], size: [number, number], { stuckY = false } = {}) => {
  const [x0, y0, x1, y1] = content
  const calls: string[] = []
  let focus: [number, number] = [size[0] / 2, size[1] / 2]
  let scale = 1
  const at = ([x, y]: number[]) => [size[0] / 2 + (x - focus[0]) * scale, size[1] / 2 + (y - focus[1]) * scale]
  const graph = {
    fitCenter: () => {
      calls.push('fitCenter')
      // `stuckY`: @antv/g-lite 2.7.0, asked to put its camera at exactly y 0, keeps the y it had (#1545).
      focus = [(x0 + x1) / 2, stuckY ? focus[1] : (y0 + y1) / 2]
      return Promise.resolve()
    },
    getCanvas: () => ({ getBounds: () => ({ max: [x1, y1, 0], min: [x0, y0, 0] }) }),
    getSize: () => size,
    getViewportByCanvas: at,
    translateBy: ([dx, dy]: number[]) => {
      calls.push(`translateBy ${dx},${dy}`)
      focus = [focus[0] - dx / scale, focus[1] - dy / scale]
      return Promise.resolve()
    },
    zoomTo: (zoom: number) => {
      calls.push(`zoomTo ${zoom}`)
      scale = zoom
      return Promise.resolve()
    },
  }
  return { calls, graph: graph as unknown as NaturalViewportGraph, left: () => at([x0, y0])[0], top: () => at([x0, y0])[1] }
}

describe('placeAtNaturalSize — cards at the size they were designed at', () => {
  it('never scales: zoom 1, whatever the box — one small card is not blown up to fill it', async () => {
    const { calls, graph } = viewport([0, 0, 156, 72], [780, 360])
    await placeAtNaturalSize(graph)
    expect(calls.filter((call) => call.startsWith('zoomTo'))).toEqual(['zoomTo 1'])
  })

  it('a graph that fits is centred, and nothing else moves it', async () => {
    const { calls, graph, left } = viewport([0, 0, 472, 176], [914, 360])
    await placeAtNaturalSize(graph)
    expect(calls).toEqual(['zoomTo 1', 'fitCenter'])
    expect(left()).toBe((914 - 472) / 2)
  })

  it('a graph WIDER than its box keeps its first column in view: left edge pinned, not both ends cut', async () => {
    // builder-publish at 1:1 — four columns of 156 with 160 between them — in an 826px box.
    const { calls, graph, left, top } = viewport([0, 0, 1104, 176], [826, 360])
    await placeAtNaturalSize(graph)
    expect(left()).toBe(NATURAL_PADDING)
    expect(top()).toBe((360 - 176) / 2)
    expect(calls).toHaveLength(3)
  })

  it('a graph TALLER than its box keeps its top row in view', async () => {
    const { graph, top } = viewport([0, 0, 300, 900], [914, 360])
    await placeAtNaturalSize(graph)
    expect(top()).toBe(NATURAL_PADDING)
  })
})

describe('placeAtNaturalSize — at a zoom the caller asks for', () => {
  it('zooms the camera, and judges the fit by the size on screen: 1104 × 0.7 = 773 fits 826, so it is centred', async () => {
    const { calls, graph } = viewport([0, 0, 1104, 176], [826, 360])
    await placeAtNaturalSize(graph, NATURAL_PADDING, 0.7)
    expect(calls).toEqual(['zoomTo 0.7', 'fitCenter'])
  })

  it('CONTROL: the same graph at zoom 1 does not fit, and is pinned', async () => {
    const { calls, graph } = viewport([0, 0, 1104, 176], [826, 360])
    await placeAtNaturalSize(graph, NATURAL_PADDING, 1)
    expect(calls).toHaveLength(3)
  })

  it.each([1.5, 0, -1, Number.NaN])('never magnifies, and a zoom that means nothing is 1: %s', async (zoom) => {
    const { calls, graph } = viewport([0, 0, 156, 72], [780, 360])
    await placeAtNaturalSize(graph, NATURAL_PADDING, zoom)
    expect(calls[0]).toBe('zoomTo 1')
  })
})

describe('placeAtNaturalSize — a centring the camera did not take (#1545)', () => {
  it('a single row laid out around y 0, which fitCenter could not reach, is moved to the middle of the box', async () => {
    // Three cards in one chain: 72px tall, laid out from -36 to 36.
    const { calls, graph, top } = viewport([0, -36, 472, 36], [914, 360], { stuckY: true })
    await placeAtNaturalSize(graph)
    expect(top()).toBeCloseTo((360 - 72) / 2, 1)
    expect(calls).toHaveLength(3)
  })

  it('CONTROL: a centring the camera took is left alone', async () => {
    const { calls, graph } = viewport([0, -36, 472, 36], [914, 360])
    await placeAtNaturalSize(graph)
    expect(calls).toEqual(['zoomTo 1', 'fitCenter'])
  })
})

describe('revealOffset — a focused card, panned fully into its box', () => {
  const box = { bottom: 360, left: 0, right: 826, top: 0 }
  it('past the right edge: left, by the overshoot and the margin', () => {
    expect(revealOffset({ bottom: 170, left: 758, right: 914, top: 98 }, box)).toEqual([826 - NATURAL_PADDING - 914, 0])
  })
  it('past the LEFT edge — where no scroll can reach — right', () => {
    expect(revealOffset({ bottom: 170, left: -190, right: -34, top: 98 }, box)).toEqual([190 + NATURAL_PADDING, 0])
  })
  it('in view: nothing moves', () => {
    expect(revealOffset({ bottom: 170, left: 300, right: 456, top: 98 }, box)).toEqual([0, 0])
  })
})
