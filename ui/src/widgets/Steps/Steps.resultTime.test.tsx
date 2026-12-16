// @vitest-environment jsdom
/**
 * Steps: `resultCurrent` (the trail follows a Form that ended in a Result), and an item's `time`
 * (a time written after its description). Without them the widget is what it was.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { setFormResultShown } from '../Form/resultPhase'
import { setFormReviewing } from '../Form/reviewPhase'

import Steps from './Steps'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => {
  act(() => {
    setFormResultShown('f1', false)
    setFormReviewing('f1', false)
  })
  cleanup()
})

const items = [{ title: 'Your details' }, { title: 'Check your inbox' }, { title: 'Approved' }]
const activeTitle = (container: HTMLElement) => container.querySelector('.ant-steps-item-process .ant-steps-item-title')?.textContent

describe('Steps resultCurrent', () => {
  it('moves the trail while a Form shows its Result, and back when it does not', () => {
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ current: 0, items, resultCurrent: 1 }} />)
    expect(activeTitle(container)).toBe('Your details')
    act(() => { setFormResultShown('f1', true) })
    expect(activeTitle(container)).toBe('Check your inbox')
    act(() => { setFormResultShown('f1', false) })
    expect(activeTitle(container)).toBe('Your details')
  })

  it('a Result wins over a Review', () => {
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ current: 0, items, resultCurrent: 2, reviewCurrent: 1 }} />)
    act(() => { setFormReviewing('f1', true) })
    expect(activeTitle(container)).toBe('Check your inbox')
    act(() => { setFormResultShown('f1', true) })
    expect(activeTitle(container)).toBe('Approved')
  })

  it('without resultCurrent a Result changes nothing', () => {
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ current: 0, items }} />)
    act(() => { setFormResultShown('f1', true) })
    expect(activeTitle(container)).toBe('Your details')
  })
})

describe('Steps item time', () => {
  const now = Date.now()
  const iso = (agoMs: number) => new Date(now - agoMs).toISOString()

  it('writes the time after the description, as "ago" by default', () => {
    render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ items: [{ description: 'Last heard', time: { value: iso(3 * 60_000) }, title: 'Agent' }] }} />)
    expect(screen.getByText(/Last heard/).textContent).toMatch(/^Last heard \d+ minutes? ago$/)
  })

  it('stands alone with no description, in the format asked for', () => {
    render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ items: [{ time: { format: 'age', value: iso(3 * 60_000) }, title: 'Agent' }], variant: 'bars' }} />)
    expect(document.body.textContent).toMatch(/\d+ minutes?(?! ago)/)
    expect(document.body.textContent).not.toMatch(/minutes? ago/)
  })

  it('a time that does not parse is written as it is', () => {
    render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ items: [{ description: 'Last heard', time: { value: 'not a date' }, title: 'Agent' }] }} />)
    expect(screen.getByText(/Last heard/).textContent).toBe('Last heard not a date')
  })
})

describe('Steps time tokens in title and description', () => {
  const when = '2026-03-04T10:00:00Z'

  it('writes {date:…} in the viewer language, EN and IT', async () => {
    const { setLocale } = await import('../../i18n')
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ items: [{ description: `Approved {date:${when}}`, title: `Stage {date:${when}}` }] }} />)
    expect(container.textContent).toMatch(/Stage 4 Mar/)
    expect(container.textContent).toMatch(/Approved 4 Mar/)
    cleanup()
    await setLocale('it')
    const it = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ items: [{ description: `Approved {date:${when}}`, title: `Stage {date:${when}}` }] }} />)
    expect(it.container.textContent).toMatch(/Stage 4 mar/)
    expect(it.container.textContent).not.toContain('{date')
    await setLocale('en')
  })

  it('writes {age:…} as a localized span, also in the bars variant', async () => {
    const { setLocale } = await import('../../i18n')
    const old = new Date(Date.now() - 4 * 86_400_000).toISOString()
    await setLocale('it')
    const { container } = render(<Steps resourcesRefs={{ items: [] }} uid='s' widgetData={{ items: [{ description: `da {age:${old}}`, title: 'Fase' }], variant: 'bars' }} />)
    expect(container.textContent).toMatch(/da 4 giorni/)
    await setLocale('en')
  })
})
