// @vitest-environment jsdom
/**
 * `tags[].labelKey` (and `labelParams`) on the PageHeader: the same sibling-key contract as every other widget, so a status pill in the
 * page header reads in the viewer's language. The literal `label` beside it is the fallback. (The key is resolved by resolveMessageKeys,
 * which reaches into the `tags` array; these tests pin that for this widget, in both languages.)
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import PageHeader from './PageHeader'
import type { PageHeaderWidgetData } from './PageHeader'

vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div data-testid='action' /> }))

const draw = (tags: unknown[]) => {
  const widgetData = resolveMessageKeys({ allowedResources: [], items: [], tags, title: 'Blueprint' }, 'PageHeader @ test') as unknown as PageHeaderWidgetData
  return render(<MemoryRouter><PageHeader resourcesRefs={{ items: [] }} uid='ph' widgetData={widgetData} /></MemoryRouter>)
}

describe('PageHeader tags[].labelKey', () => {
  beforeEach(async () => {
    i18n.addResources('en', 'translation', { 'test.pill.count': '{count} not ready', 'test.pill.ready': 'Ready' })
    i18n.addResources('it', 'translation', { 'test.pill.count': '{count} non pronti', 'test.pill.ready': 'Pronto' })
    await setLocale('en')
  })
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  it('English: the pill reads the catalog text', () => {
    draw([{ color: 'success', label: 'Ready', labelKey: 'test.pill.ready' }])
    expect(screen.getByText('Ready')).not.toBeNull()
  })

  it('Italian: the same pill reads the Italian text', async () => {
    await setLocale('it')
    draw([{ color: 'success', label: 'Ready', labelKey: 'test.pill.ready' }])
    expect(screen.getByText('Pronto')).not.toBeNull()
    expect(screen.queryByText('Ready')).toBeNull()
  })

  it('labelParams fill the message', async () => {
    await setLocale('it')
    draw([{ color: 'error', label: '3 not ready', labelKey: 'test.pill.count', labelParams: { count: 3 } }])
    expect(screen.getByText('3 non pronti')).not.toBeNull()
  })

  it('a key the catalog lacks leaves the literal, never the key', async () => {
    await setLocale('it')
    draw([{ color: 'gray', label: 'Unknown', labelKey: 'test.pill.nope' }])
    expect(screen.getByText('Unknown')).not.toBeNull()
  })

  it('with no key the literal is shown as written', () => {
    draw([{ color: 'gray', label: 'Paused' }])
    expect(screen.getByText('Paused')).not.toBeNull()
  })
})
