// @vitest-environment jsdom
/**
 * The eye switch on the rail's context strip (issue #972). Off, no turn says anything about the
 * page: not the route, the URL params, the widgets or the page status, not in the full envelope,
 * not in the short "unchanged" note, and not in dictation's vocabulary hints. Agentiko's own work
 * (preview verdicts, compose refusals) still rides, so a build in progress keeps working.
 */
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { createElement } from 'react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { ContextStrip } from './ContextStrip'
import { setPreviewRender } from './previewBus'
import { agentikoScreenShareStore, createScreenShareStore } from './screenShareStore'
import { SCREEN_SHARE_KEY } from './storageKeys'
import type { PageContextEnvelope } from './types'
import { buildContextDelta, serializePageContext, useAgentikoContext } from './useAgentikoContext'
import { contextVocabulary } from './voiceWiring'

const ENDPOINT = '/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=clusters-table&namespace=acme'

/** A client with one mounted widget query holding a two-row table named `clusters-table`. */
const clientWithTable = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const queryKey = ['widgets', ENDPOINT]
  const observer = new QueryObserver(client, { queryFn: () => new Promise(() => undefined), queryKey })
  observer.subscribe(() => undefined)
  client.setQueryData(queryKey, { pages: [{ kind: 'Table', metadata: { name: 'clusters-table' }, status: { widgetData: { data: [{ name: 'prod' }, { name: 'dev' }] } } }] })
  return client
}

const collectOn = (client: QueryClient) => renderHook(() => useAgentikoContext(), {
  wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children),
}).result.current.collect()

const collectAt = (url: string) => {
  window.history.replaceState(null, '', url)
  return collectOn(clientWithTable())
}

afterEach(() => {
  cleanup()
  agentikoScreenShareStore.setShared(true)
  setPreviewRender(null)
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('the screen-share store', () => {
  it('is on by default and remembers off across a reload', () => {
    const store = createScreenShareStore()
    expect(store.getSnapshot()).toBe(true)
    store.toggle()
    expect(localStorage.getItem(SCREEN_SHARE_KEY)).toBe('off')
    expect(createScreenShareStore().getSnapshot()).toBe(false)
  })

  it('tells its subscribers when the switch moves, once per change', () => {
    const store = createScreenShareStore()
    let calls = 0
    store.subscribe(() => { calls += 1 })
    store.setShared(false)
    store.setShared(false)
    store.setShared(true)
    expect(calls).toBe(2)
  })

  it('follows a change made in another tab', () => {
    const store = createScreenShareStore()
    localStorage.setItem(SCREEN_SHARE_KEY, 'off')
    window.dispatchEvent(new StorageEvent('storage', { key: SCREEN_SHARE_KEY }))
    expect(store.getSnapshot()).toBe(false)
  })
})

describe('collect() with the eye off', () => {
  it('sends the page while sharing', () => {
    const shared = collectAt('/clusters?status=open')
    expect(shared.screen).toBeUndefined()
    expect(shared.route).toBe('/clusters')
    expect(shared.widgets).toHaveLength(1)
  })

  it('carries nothing about the page, but keeps Agentiko\'s own preview verdict', () => {
    setPreviewRender({ problems: ['Table pods: empty — 0 rows'], rendered: [] })
    agentikoScreenShareStore.setShared(false)
    const hidden = collectAt('/clusters?status=open')
    expect(hidden).toMatchObject({ route: '', screen: 'hidden', widgets: [] })
    expect(hidden).not.toHaveProperty('extras')
    expect(hidden).not.toHaveProperty('focus')
    expect(hidden).not.toHaveProperty('pageStatus')
    expect(hidden.previewRender?.problems).toEqual(['Table pods: empty — 0 rows'])
  })

  it('gives dictation no page names to hint with', () => {
    expect(contextVocabulary(collectAt('/clusters'))).toContain('clusters-table')
    agentikoScreenShareStore.setShared(false)
    expect(contextVocabulary(collectAt('/clusters'))).toEqual([])
  })
})

describe('the wire with the eye off', () => {
  const page: PageContextEnvelope = { focus: 'Clusters', pageStatus: 'ready', route: '/clusters', widgets: [{ endpoint: ENDPOINT, kind: 'Table', name: 'clusters-table' }] }
  const hidden: PageContextEnvelope = { route: '', screen: 'hidden', widgets: [] }

  it('says sharing is off instead of sending an empty page', () => {
    const wire = serializePageContext(hidden)
    expect(wire).toContain('turned off screen sharing')
    expect(wire).toContain('"screen": "hidden"')
    expect(wire).not.toContain('"route"')
    expect(wire).not.toContain('"widgets"')
  })

  it('never collapses across a switch, and the off note names no page', () => {
    expect(buildContextDelta(hidden, page)).toBe(serializePageContext(hidden))
    expect(buildContextDelta(page, hidden)).toBe(serializePageContext(page))
    const stillOff = buildContextDelta(hidden, hidden)
    expect(stillOff).toContain('screen sharing is still off')
    expect(stillOff).not.toMatch(/Clusters|widgets/)
  })

  it('still sends a changed preview verdict while off', () => {
    const withProblems = { ...hidden, previewRender: { problems: ['Table pods: empty — 0 rows'], rendered: [] } }
    expect(buildContextDelta(withProblems, hidden)).toContain('Table pods: empty')
  })
})

describe('the context strip', () => {
  it('is a switch: pressed while sharing, and a click turns sharing off', () => {
    const { rerender } = render(<ContextStrip context={{ focus: 'Clusters', identity: { username: 'acme' }, route: '/clusters', widgets: [] }} />)
    const strip = screen.getByTestId('agentiko-context-strip')
    expect(strip.getAttribute('aria-pressed')).toBe('true')
    expect(strip.textContent).toContain('can see this page')
    expect(strip.textContent).not.toMatch(/widgets?\b/)
    expect(strip.getAttribute('title')).toMatch(/^0 widgets in view\./)
    fireEvent.click(strip)
    expect(agentikoScreenShareStore.getSnapshot()).toBe(false)
    rerender(<ContextStrip context={{ identity: { username: 'acme' }, route: '', screen: 'hidden', widgets: [] }} />)
    expect(strip.getAttribute('aria-pressed')).toBe('false')
    expect(strip.textContent).toContain('cannot see this page')
    expect(strip.textContent).toContain('acme')
    expect(strip.textContent).not.toContain('Clusters')
  })
})
