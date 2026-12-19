// @vitest-environment jsdom
/**
 * PageHeader `tagsPlacement`: `below` puts the status pills on a row of their own under the subtitle, not beside the title.
 * Unset (or `title`), they are on the title line as they were.
 */
import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import PageHeader, { type PageHeaderWidgetData } from './PageHeader'
import styles from './PageHeader.module.css'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div /> }))

afterEach(cleanup)

const draw = (widgetData: Partial<PageHeaderWidgetData>) => render(
  <MemoryRouter>
    <PageHeader
      resourcesRefs={{ items: [] }}
      uid='ph'
      widgetData={{ items: [], subtitle: 'Composition · acme', tags: [{ color: 'green', label: 'Ready' }, { color: 'orange', label: 'Updating' }], title: 'Role', ...widgetData }}
    />
  </MemoryRouter>,
).container

describe('PageHeader tagsPlacement', () => {
  it('unset and title: the pills are on the title line', () => {
    [{}, { tagsPlacement: 'title' as const }].forEach((extra) => {
      const container = draw(extra)
      expect(container.querySelector(`.${styles.titleLine}`)?.textContent).toContain('Ready')
      expect(container.querySelector(`.${styles.tagsBelow}`)).toBeNull()
      cleanup()
    })
  })

  it('below: the pills are on a row after the subtitle, and not on the title line', () => {
    const container = draw({ tagsPlacement: 'below' })
    const row = container.querySelector(`.${styles.tagsBelow}`)
    expect(row?.textContent).toContain('Ready')
    expect(row?.textContent).toContain('Updating')
    expect(container.querySelector(`.${styles.titleLine}`)?.textContent).not.toContain('Ready')
    const subtitle = container.querySelector(`.${styles.subtitle}`) as Element
    expect(subtitle.compareDocumentPosition(row as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('below with no tags draws no empty row', () => {
    expect(draw({ tags: [], tagsPlacement: 'below' }).querySelector(`.${styles.tagsBelow}`)).toBeNull()
  })

  it('a tag\'s own placement: the state pill under the title, the badges under the subtitle', () => {
    const container = draw({
      tags: [
        { color: 'green', label: 'Ready', placement: 'belowTitle' },
        { color: 'blue', label: 'v1.3.2', placement: 'belowSubtitle' },
        { color: 'gray', label: 'Certified', placement: 'belowSubtitle' },
      ],
    })
    expect(container.querySelector(`.${styles.titleLine}`)?.textContent).not.toMatch(/Ready|v1\.3\.2|Certified/)
    const underTitle = container.querySelector(`.${styles.tagsBelowTitle}`) as Element
    const underSubtitle = container.querySelector(`.${styles.tagsBelow}`) as Element
    expect(underTitle.textContent).toBe('Ready')
    expect(underSubtitle.textContent).toContain('v1.3.2')
    expect(underSubtitle.textContent).toContain('Certified')
    const subtitle = container.querySelector(`.${styles.subtitle}`) as Node
    expect(subtitle.compareDocumentPosition(underTitle) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    expect(subtitle.compareDocumentPosition(underSubtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a tag with no placement follows tagsPlacement, tag by tag', () => {
    const container = draw({ tags: [{ color: 'green', label: 'Ready', placement: 'title' }, { color: 'gray', label: 'Certified' }], tagsPlacement: 'below' })
    expect(container.querySelector(`.${styles.titleLine}`)?.textContent).toContain('Ready')
    expect(container.querySelector(`.${styles.tagsBelow}`)?.textContent).toBe('Certified')
  })
})
