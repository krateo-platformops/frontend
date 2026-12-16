// @vitest-environment jsdom
/**
 * A status pill's glyph follows the Kubernetes token the resource wrote, not the words the viewer
 * reads: the same CR, keyed, must carry the same glyph in English and in Italian. The caller hands
 * the pill the resolved text; the literal beside its key comes from i18n/resolveKeys `literalOf`.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { resolveMessageKeys, setLocale } from '../../i18n'
import Card from '../../widgets/Card/Card'
import PageHeader from '../../widgets/PageHeader/PageHeader'
import Tag from '../../widgets/Tag/Tag'

vi.mock('../WidgetRenderer', () => ({ default: () => null }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))

const KEY = 'app.compositions.rollout.ready'
const LANGUAGES = ['en', 'it'] as const

const family = (container: HTMLElement) => container.querySelector('[data-state-family]')?.getAttribute('data-state-family') ?? null

const resolved = async (lang: (typeof LANGUAGES)[number], widgetData: Record<string, unknown>) => {
  await setLocale(lang)
  return resolveMessageKeys(widgetData)
}

describe('the state glyph of a keyed status pill does not depend on the language', () => {
  afterEach(() => { cleanup() })

  it.each(LANGUAGES)('Tag, %s', async (lang) => {
    const widgetData = await resolved(lang, { color: 'green', label: 'Ready', labelKey: KEY })
    const { container } = render(<Tag resourcesRefs={{ items: [] }} uid='t' widgetData={widgetData as never} />)
    expect(container.textContent).toBe(lang === 'it' ? 'Pronta' : 'Ready')
    expect(family(container)).toBe('healthy')
  })

  it.each(LANGUAGES)('PageHeader tags, %s', async (lang) => {
    const widgetData = await resolved(lang, { allowedResources: [], items: [], tags: [{ color: 'green', label: 'Ready', labelKey: KEY }], title: 'Compositions' })
    const { container } = render(
      <MemoryRouter>
        <PageHeader resourcesRefs={{ items: [] }} uid='ph' widgetData={widgetData as never} />
      </MemoryRouter>,
    )
    expect(container.textContent).toContain(lang === 'it' ? 'Pronta' : 'Ready')
    expect(family(container)).toBe('healthy')
  })

  it.each(LANGUAGES)('Card extra, %s', async (lang) => {
    const widgetData = await resolved(lang, { extra: 'Ready', extraKey: KEY, extraStatus: 'success', extraVariant: 'tag', items: [], title: 'Card' })
    const { container } = render(
      <MemoryRouter>
        <App>
          <Card resourcesRefs={{ items: [] }} uid='c' widgetData={widgetData as never} />
        </App>
      </MemoryRouter>,
    )
    expect(container.textContent).toContain(lang === 'it' ? 'Pronta' : 'Ready')
    expect(family(container)).toBe('healthy')
  })
})
