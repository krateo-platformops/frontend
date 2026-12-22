// @vitest-environment jsdom
/**
 * The watch that keeps a chart's tooltip inside the window lives only as long as the charts do.
 */
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { LAYER } from '../theme/layers'

import { useChartTooltip } from './useChartTooltip'

const tooltip = (): HTMLElement => {
  const element = document.createElement('div')
  element.className = 'g2-tooltip'
  element.style.left = '5000px'
  element.style.top = '5000px'
  document.body.appendChild(element)
  return element
}

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('useChartTooltip', () => {
  it('mounts the tooltip on body, through G2\'s own option', () => {
    const { result } = renderHook(() => useChartTooltip())
    expect(result.current.tooltip.mount).toBe('body')
  })

  it('fits a tooltip G2 placed across the window edge, when it is added and when it is moved again', async () => {
    renderHook(() => useChartTooltip())
    const element = tooltip()
    await vi.waitFor(() => { expect(parseFloat(element.style.left)).toBeLessThan(window.innerWidth) })
    element.style.left = '9000px'
    await vi.waitFor(() => { expect(parseFloat(element.style.left)).toBeLessThan(window.innerWidth) })
  })

  it('lifts the tooltip above the page\'s fixed corner controls (G2 gives it z-index 8, the language select has 10)', async () => {
    renderHook(() => useChartTooltip())
    const element = tooltip()
    element.style.zIndex = '8'
    await vi.waitFor(() => { expect(element.style.zIndex).toBe(String(LAYER.TOOLTIP)) })
    expect(LAYER.TOOLTIP).toBeGreaterThan(10)
  })

  it('observes with one pair of observers however many charts are on the page, and re-rendering adds none', () => {
    const observe = vi.spyOn(MutationObserver.prototype, 'observe')
    const first = renderHook(() => useChartTooltip())
    const second = renderHook(() => useChartTooltip())
    first.rerender()
    second.rerender()
    expect(observe).toHaveBeenCalledTimes(1)
  })

  it('after the last chart is gone no observer is left: a tooltip is not touched', async () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')
    const first = renderHook(() => useChartTooltip())
    const second = renderHook(() => useChartTooltip())
    first.unmount()
    expect(disconnect).not.toHaveBeenCalled()
    second.unmount()
    expect(disconnect).toHaveBeenCalledTimes(2)
    const element = tooltip()
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(element.style.left).toBe('5000px')
  })
})
