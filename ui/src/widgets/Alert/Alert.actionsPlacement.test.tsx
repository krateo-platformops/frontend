// @vitest-environment jsdom
/**
 * Alert `actionsPlacement`: where the buttons sit. auto (the default) keeps them at the alert's end and moves them onto a row of
 * their own under the text when the alert's OWN container is narrow (a 376px side column left the description a word a line);
 * `end` never moves them, `below` always does. jsdom has no layout, so the container width is what a stubbed ResizeObserver reports.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => <button type='button'>{widgetEndpoint}</button>,
}))

import Alert, { actionsBelow, ACTIONS_BELOW_WIDTH, type AlertWidgetData } from './Alert'

const original = globalThis.ResizeObserver
afterEach(() => {
  cleanup()
  globalThis.ResizeObserver = original
})

const refs = { items: [{ allowed: true, id: 'update', path: '/call?b=update', payload: {}, verb: 'GET' as const }] }

const draw = (extra: Partial<AlertWidgetData>, width: number) => {
  globalThis.ResizeObserver = class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(element: Element) { this.callback([{ contentRect: { width }, target: element } as ResizeObserverEntry], this) }
    unobserve() { /* nothing */ }
    disconnect() { /* nothing */ }
  }
  return render(<Alert resourcesRefs={refs} uid='a' widgetData={{ actions: [{ resourceRefId: 'update' }], description: 'Version 1.4.0 is out.', title: 'Update', ...extra }} />).container
}
const box = (container: HTMLElement) => container.querySelector('.ant-alert')!.className

describe('Alert actionsPlacement', () => {
  it('auto: in a 376px column the buttons go under the text', () => {
    expect(box(draw({}, 376))).toMatch(/actionsBelow/)
  })

  it('auto: in a wide container they stay at the end, as before', () => {
    expect(box(draw({}, 900))).not.toMatch(/actionsBelow/)
    cleanup()
    expect(box(draw({ actionsPlacement: 'auto' }, 900))).not.toMatch(/actionsBelow/)
  })

  it('end keeps them at the end in a narrow container; below moves them in a wide one', () => {
    expect(box(draw({ actionsPlacement: 'end' }, 376))).not.toMatch(/actionsBelow/)
    cleanup()
    expect(box(draw({ actionsPlacement: 'below' }, 900))).toMatch(/actionsBelow/)
  })

  it('also in the compact alert', () => {
    expect(box(draw({ compact: true }, 376))).toMatch(/actionsBelow/)
  })

  it('the threshold: below it narrow, at it wide; an unmeasured container keeps the end', () => {
    expect(actionsBelow(undefined, ACTIONS_BELOW_WIDTH - 1)).toBe(true)
    expect(actionsBelow(undefined, ACTIONS_BELOW_WIDTH)).toBe(false)
    expect(actionsBelow(undefined, 0)).toBe(false)
  })

  it('an alert without actions is not wrapped: the markup it always had', () => {
    const container = draw({ actions: undefined }, 376)
    expect(container.firstElementChild!.className).toMatch(/ant-alert/)
  })
})
