// @vitest-environment jsdom
/**
 * Paragraph with `sessionPick` AND `textLinks`: the counts are written first, then the messages are chosen, then the link is put
 * into the sentence. The real renderer and the real Paragraph; the read is the stand-in.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from '../../components/WidgetRenderer/WidgetRenderer'
import { i18n, setLocale } from '../../i18n'
import type { Widget } from '../../types/Widget'

import '../load'

const at = (day: number) => Date.parse(`2026-12-${day}T00:00:00Z`)

const WIDGET = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Paragraph',
  metadata: { annotations: {}, name: 'since', namespace: 'ns', uid: 'uid-since' },
  spec: {},
  status: {
    actions: {},
    resourcesRefs: { items: [] },
    widgetData: {
      hideWhenEmpty: true,
      sessionPick: [
        { into: 'textParams.count', times: [at(1), at(21), at(22)], value: 'previousLogin' },
        { into: 'textLinks.0.labelParams.count', times: [at(1), at(21), at(22)], value: 'previousLogin' },
      ],
      text: '',
      textKey: 'test.since.line',
      textLinks: [{ href: '/compositions', label: 'Show them', labelKey: 'test.since.show', labelParams: {}, token: 'all' }],
      textParams: { all: '{all}' },
    },
  },
} as unknown as Widget

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: {
      data: WIDGET,
      dataUpdatedAt: 1,
      error: null,
      fetchNextPage: () => Promise.resolve(),
      hasNextPage: false,
      isFetching: false,
      isFetchingNextPage: false,
      isLoading: false,
      isPending: false,
      isStale: false,
      refetch: () => Promise.resolve(),
    },
    serverPagination: undefined,
    timedOut: false,
    widgetId: 'since-id',
  }),
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

const draw = () => render(
  <MemoryRouter>
    <App><WidgetRenderer widgetEndpoint='/call?resource=paragraphs&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=since&namespace=ns' /></App>
  </MemoryRouter>,
)
const signedInBefore = () => { localStorage.setItem('K_user', JSON.stringify({ previousLogin: '2026-12-20T00:00:00Z', user: { username: 'ada' } })) }

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', { 'test.since.line': '{count, plural, one {# change} other {# changes}} since you last signed in · {all}', 'test.since.show': '{count, plural, one {Show it} other {Show all #}}' }, true, true)
  i18n.addResourceBundle('it', 'translation', { 'test.since.line': '{all} · {count, plural, one {# modifica} other {# modifiche}} dall’ultimo accesso', 'test.since.show': '{count, plural, one {Mostrala} other {Mostra tutte e #}}' }, true, true)
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  void setLocale('en')
})

describe('Paragraph with sessionPick and textLinks', () => {
  it('writes the count into the sentence and into the words of the link', async () => {
    signedInBefore()
    draw()
    const link = await screen.findByRole('link', { name: 'Show all 2' })
    expect(link.getAttribute('href')).toBe('/compositions')
    expect(link.closest('.ant-typography')?.textContent).toBe('2 changes since you last signed in · Show all 2')
  })

  it('in Italian, where the catalog puts the link first', async () => {
    await setLocale('it')
    signedInBefore()
    draw()
    const link = await screen.findByRole('link', { name: 'Mostra tutte e 2' })
    expect(link.closest('.ant-typography')?.textContent).toBe('Mostra tutte e 2 · 2 modifiche dall’ultimo accesso')
  })

  it('with no previous sign-in there is no count, so with an empty `text` and `hideWhenEmpty` neither the sentence nor its link is drawn', async () => {
    const view = draw()
    await vi.waitFor(() => { expect(view.container.querySelector('.ant-skeleton')).toBeNull() })
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.body.textContent).not.toMatch(/changes|\{all\}/)
  })
})
