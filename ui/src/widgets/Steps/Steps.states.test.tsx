// @vitest-environment jsdom
/**
 * Steps, one look: coloured bars across or down, four states told by words and a tick as well as colour, `who`,
 * a result that is not a success keeping the step and marking it failed, no step now, a narrow container, and a chart
 * written for the old antd Steps still validating and drawing.
 */
import { act, cleanup, render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setFormResultShown } from '../Form/resultPhase'

import { BACK_ACROSS_MARGIN, hasLongDetails, MIN_STEP_WIDTH, stepLayout } from './stepLayout'
import Steps, { type StepsWidgetData } from './Steps'

let observed: ((entries: { contentRect: { width: number } }[]) => void) | undefined
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: typeof observed) { observed = callback }
    observe() { /* measured through `resize` */ }
    disconnect() { /* nothing held */ }
  })
})
afterEach(() => {
  act(() => { setFormResultShown('f1', false) })
  cleanup()
  vi.unstubAllGlobals()
})

const resize = (width: number) => {
  act(() => { observed?.([{ contentRect: { width } }]) })
}
const draw = (widgetData: StepsWidgetData) => {
  const router = createMemoryRouter([{ element: <Steps resourcesRefs={{ items: [] }} uid='s' widget={{} as never} widgetData={widgetData} />, path: '/' }])
  return render(<RouterProvider router={router} />)
}
const steps = (container: HTMLElement) => [...container.querySelectorAll('ol > li')]
const eyebrows = (container: HTMLElement) => steps(container).map((li) => li.firstElementChild?.textContent)
const list = (container: HTMLElement) => container.querySelector('ol')!.className

const three: StepsWidgetData['items'] = [{ title: 'Choose', who: 'You' }, { title: 'Fill in', who: 'You' }, { title: 'Krateo creates it', who: 'The platform' }]

describe('Steps — the four states, told by words and a tick, not by colour alone', () => {
  it('done: Step N ✓; now: who and Now; not started: Step N; failed: Failed', () => {
    const { container } = draw({ current: 1, items: [...three, { status: 'error', title: 'Open it' }] })
    expect(steps(container).map((li) => li.getAttribute('data-status'))).toEqual(['finish', 'process', 'wait', 'error'])
    expect(eyebrows(container)).toEqual(['Step 1 · You ✓', 'Step 2 · You · Now', 'Step 3 · The platform', 'Step 4 · Failed'])
    expect(steps(container)[1].getAttribute('aria-current')).toBe('step')
  })

  it('without who: Step N · Now, Step N ✓', () => {
    const { container } = draw({ current: 1, items: [{ description: 'a', title: 'A' }, { description: 'b', title: 'B' }, { description: 'c', title: 'C' }] })
    expect(eyebrows(container)).toEqual(['Step 1 ✓', 'Step 2 · Now', 'Step 3'])
  })

  it('a page’s own text replaces Step N, and who and the state follow', () => {
    const { container } = draw({ current: 0, items: [{ eyebrow: '10:32', title: 'Opened', who: 'You' }] })
    expect(eyebrows(container)).toEqual(['10:32 · You · Now'])
  })
})

describe('Steps — no step is now', () => {
  it('status wait on every item: no Now, no aria-current', () => {
    const { container } = draw({ current: 0, items: three.map((item) => ({ ...item, status: 'wait' as const })) })
    expect(steps(container).map((li) => li.getAttribute('data-status'))).toEqual(['wait', 'wait', 'wait'])
    expect(container.querySelector('[aria-current]')).toBeNull()
    expect(container.textContent).not.toContain('Now')
  })
})

describe('Steps — a result that is not a success keeps the step and marks it failed', () => {
  const widgetData: StepsWidgetData = { current: 1, items: [{ description: 'a', title: 'Your details' }, { description: 'b', title: 'Approval' }, { description: 'c', title: 'Done' }], resultCurrent: 2 }

  it('a success moves the trail', () => {
    const { container } = draw(widgetData)
    act(() => { setFormResultShown('f1', true) })
    expect(steps(container).map((li) => li.getAttribute('data-status'))).toEqual(['finish', 'finish', 'process'])
  })

  it('a warning or an error keeps the current step, failed, with no tick on the steps after', () => {
    const { container } = draw(widgetData)
    act(() => { setFormResultShown('f1', true, true) })
    expect(steps(container).map((li) => li.getAttribute('data-status'))).toEqual(['finish', 'error', 'wait'])
    expect(eyebrows(container)[1]).toBe('Step 2 · Failed')
    act(() => { setFormResultShown('f1', false) })
    expect(steps(container).map((li) => li.getAttribute('data-status'))).toEqual(['finish', 'process', 'wait'])
  })
})

describe('Steps — across or down by the widget’s own container', () => {
  it('unset, with room for every step: across', () => {
    const { container } = draw({ items: three })
    resize(three.length * MIN_STEP_WIDTH)
    expect(list(container)).toMatch(/across/)
  })

  it('unset, a step with a long message: down, though there is room', () => {
    const { container } = draw({ items: [{ description: 'x'.repeat(120), title: 'Log' }, { title: 'Next' }] })
    resize(1200)
    expect(list(container)).toMatch(/down/)
  })

  it('orientation vertical is always down; horizontal stays across with room, long message or not', () => {
    const vertical = draw({ items: three, orientation: 'vertical' })
    resize(1200)
    expect(list(vertical.container)).toMatch(/down/)
    cleanup()
    const horizontal = draw({ items: [{ description: 'x'.repeat(120), title: 'Log' }, { title: 'Next' }], orientation: 'horizontal' })
    resize(1200)
    expect(list(horizontal.container)).toMatch(/across/)
  })

  it('too narrow for every step: down when they carry details', () => {
    const { container } = draw({ items: [{ description: 'One', title: 'A' }, { description: 'Two', title: 'B' }, { title: 'C' }], orientation: 'horizontal' })
    resize(300)
    expect(list(container)).toMatch(/down/)
  })

  it('too narrow, steps with no details: one line of thin bars and "Step 1 of 3 · title"', () => {
    const { container } = draw({ current: 0, items: [{ title: 'Your personal details and preferences' }, { title: 'Configure the environment' }, { title: 'Review everything and create it' }] })
    resize(300)
    expect(container.querySelectorAll('ol > li')).toHaveLength(3)
    expect(container.textContent).toContain('Step 1 of 3')
    expect(container.textContent).toContain('Your personal details and preferences')
    expect(container.querySelector('li[aria-current="step"]')).not.toBeNull()
  })

  it('narrow: current shows the current step’s text only, details included', () => {
    const { container } = draw({ current: 1, items: [{ description: 'Pick one', title: 'Choose' }, { description: 'Set parameters', title: 'Configure' }, { title: 'Review' }], narrow: 'current' })
    resize(300)
    expect(container.textContent).toContain('Step 2 of 3')
    expect(container.textContent).toContain('Set parameters')
    expect(container.textContent).not.toContain('Pick one')
  })

  it('too narrow with nothing now: down, since one line of bars has no step to name', () => {
    const { container } = draw({ items: three.map((item) => ({ ...item, status: 'wait' as const })), narrow: 'current' })
    resize(300)
    expect(list(container)).toMatch(/down/)
  })

  it('at the limit width it does not flip: a scrollbar taking 15px, or a drag by a few px, keeps the layout', () => {
    const { container } = draw({ items: three.map((item) => ({ ...item, description: 'Details' })) })
    const limit = three.length * MIN_STEP_WIDTH
    resize(limit)
    expect(list(container)).toMatch(/across/)
    resize(limit - 1)
    expect(list(container)).toMatch(/down/)
    // Going down lengthened the page: its scrollbar takes 15px, and the width stays below the limit.
    resize(limit - 1 + 15)
    expect(list(container)).toMatch(/down/)
    resize(limit + BACK_ACROSS_MARGIN - 1)
    expect(list(container)).toMatch(/down/)
    resize(limit + BACK_ACROSS_MARGIN)
    expect(list(container)).toMatch(/across/)
    // Across again, and a drag back just under the limit goes down once more: one step each way, no oscillation.
    resize(limit - 1)
    expect(list(container)).toMatch(/down/)
  })

  it('an unmeasured container counts as having room', () => {
    expect(stepLayout({ hasNow: true, items: three, width: 0 })).toBe('across')
  })

  it('hasLongDetails: a widget, a multi-line text or a long one', () => {
    expect(hasLongDetails({ resourceRefId: 'x', title: 'a' })).toBe(true)
    expect(hasLongDetails({ description: 'a\nb', title: 'a' })).toBe(true)
    expect(hasLongDetails({ description: 'short', title: 'a' })).toBe(false)
  })
})

describe('Steps — the thin form: steps that are only titles', () => {
  const titles: StepsWidgetData['items'] = [{ title: 'Creating' }, { title: 'Configuring' }, { title: 'Ready' }]
  const states = (container: HTMLElement) => steps(container).map((li) => li.getAttribute('data-status'))

  it('a bar and a title each, one row, with no Step N line, at any width where the titles fit', () => {
    const { container } = draw({ current: 1, items: titles })
    expect(list(container)).toMatch(/thinRow/)
    expect(states(container)).toEqual(['finish', 'process', 'wait'])
    expect(container.textContent).not.toContain('Step 1')
    resize(390)
    expect(list(container)).toMatch(/thinRow/)
  })

  it('says the state in words for a screen reader: done, now, failed, not started', () => {
    const { container } = draw({ current: 1, items: [...titles, { status: 'error', title: 'Failed one' }] })
    expect(steps(container).map((li) => li.lastElementChild?.textContent)).toEqual(['done', 'Now', 'Not started', 'Failed'])
    expect(steps(container)[1].getAttribute('aria-current')).toBe('step')
  })

  it('a tick on a done step, a cross on a failed one, both hidden from a screen reader (the words say it)', () => {
    const { container } = draw({ current: 1, items: [...titles, { status: 'error', title: 'Failed one' }] })
    expect(steps(container).map((li) => li.querySelector('[class*="thinTitle"] [aria-hidden]')?.textContent?.trim() ?? '')).toEqual(['✓', '', '', '✗'])
  })

  it('percent fills the step in progress by that share, and is read as text; without it the bar is full', () => {
    const { container, rerender } = draw({ current: 1, items: titles, percent: 40 })
    const fill = (index: number) => steps(container)[index].querySelector<HTMLElement>('[class*="thinFill"]')!
    expect(fill(1).style.width).toBe('40%')
    expect(steps(container)[1].lastElementChild?.textContent).toBe('Now, 40% done')
    expect(fill(0).style.width).toBe('')
    rerender(<div />)
    cleanup()
    const plain = draw({ current: 1, items: titles })
    expect(plain.container.querySelectorAll<HTMLElement>('[class*="thinFill"]')[1].style.width).toBe('')
    expect(steps(plain.container)[1].lastElementChild?.textContent).toBe('Now')
  })

  it('a percent outside 0 to 100 is held to it', () => {
    const { container } = draw({ current: 0, items: titles, percent: 140 })
    expect(steps(container)[0].querySelector<HTMLElement>('[class*="thinFill"]')!.style.width).toBe('100%')
  })

  it('any text of a step (who, eyebrow, description, link, time, widget, subTitle) keeps the other looks', () => {
    for (const extra of [{ who: 'You' }, { eyebrow: '10:32' }, { description: 'x' }, { subTitle: 'v1' }, { link: { label: 'Back', navigateTo: '/' } }]) {
      const { container } = draw({ current: 0, items: [{ title: 'A', ...extra }, { title: 'B' }] })
      expect(list(container), JSON.stringify(extra)).not.toMatch(/thinRow/)
      cleanup()
    }
  })

  it('orientation vertical keeps the steps going down', () => {
    const { container } = draw({ current: 0, items: titles, orientation: 'vertical' })
    expect(list(container)).toMatch(/down/)
  })

  it('titles too long for one row each: the compact form of a phone, as before', () => {
    const { container } = draw({ current: 0, items: [{ title: 'Your personal details and preferences' }, { title: 'Configure the environment' }, { title: 'Review everything and create it' }] })
    resize(390)
    expect(container.textContent).toContain('Step 1 of 3')
  })
})

describe('Steps — a released chart’s old fields still validate and draw', () => {
  it('variant, size, type, titlePlacement and icon have no effect: the same bars, no antd Steps', () => {
    const { container } = draw({ current: 0, items: [{ description: 'a', icon: 'fa-user', title: 'A' }, { description: 'b', title: 'B' }], size: 'small', titlePlacement: 'vertical', type: 'navigation', variant: 'bars' })
    expect(container.querySelector('.ant-steps')).toBeNull()
    expect(eyebrows(container)).toEqual(['Step 1 · Now', 'Step 2'])
  })

  it('draws no frame of its own', () => {
    const { container } = draw({ items: three })
    expect(list(container)).not.toMatch(/frame|panel/)
  })
})
