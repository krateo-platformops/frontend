// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { asksOfWidget, boundedAsk, MAX_ASK_CHARS, pageAsksOf, usePageAsks } from './pageAsks'

const button = (path: string, over: Record<string, unknown> = {}) => ({
  kind: 'Button',
  status: { widgetData: { actions: { navigate: [{ id: 'ask', path, type: 'navigate' }] }, intent: 'agentiko', label: 'Ask Agentiko', ...over } },
})

afterEach(cleanup)

describe('asksOfWidget: the prompt an Agentiko button carries', () => {
  it('reads ?ask= from a navigate action, decoded', () => {
    expect(asksOfWidget(button('/compositions?ask=Why%20is%20web%20not%20ready%3F'))).toEqual(['Why is web not ready?'])
  })
  it('reads the last page of a cached infinite query, and spec.widgetData when there is no status', () => {
    expect(asksOfWidget({ pages: [button('/x?ask=old'), button('/x?ask=new')] })).toEqual(['new'])
    expect(asksOfWidget({ kind: 'Button', spec: { widgetData: { actions: { navigate: [{ id: 'a', path: '/x?ask=from%20spec', type: 'navigate' }] }, intent: 'agentiko' } } })).toEqual(['from spec'])
  })
  it('CONTROLS: a button without the agentiko intent, another kind of widget, a non-navigate action, a link without ask, an empty ask: nothing', () => {
    expect([
      asksOfWidget(button('/x?ask=hello', { intent: undefined })),
      asksOfWidget({ kind: 'Paragraph', status: { widgetData: { actions: { navigate: [{ path: '/x?ask=hello', type: 'navigate' }] }, intent: 'agentiko' } } }),
      asksOfWidget({ kind: 'Button', status: { widgetData: { actions: { rest: [{ id: 'r', path: '/x?ask=hello', type: 'rest' }] }, intent: 'agentiko' } } }),
      asksOfWidget(button('/x?other=1')),
      asksOfWidget(button('/x?ask=%20%20')),
      asksOfWidget(null),
      asksOfWidget('text'),
    ]).toEqual([[], [], [], [], [], [], []])
  })
})

describe('boundedAsk: the text a page can put in a prompt is bounded, and the cut shows', () => {
  it('collapses white space and leaves a short prompt as it is', () => {
    expect(boundedAsk('  why\n  is   it  slow ')).toBe('why is it slow')
  })
  it('cuts a long one at the bound with an ellipsis', () => {
    const cut = boundedAsk('a'.repeat(MAX_ASK_CHARS + 50))!
    expect([cut.length, cut.endsWith('…')]).toEqual([MAX_ASK_CHARS, true])
    expect(boundedAsk('a'.repeat(MAX_ASK_CHARS))).toBe('a'.repeat(MAX_ASK_CHARS))
  })
})

describe('pageAsksOf: at most two, no repeats, in the page\'s order', () => {
  it('keeps the first two different ones', () => {
    expect(pageAsksOf([button('/x?ask=one'), button('/x?ask=one'), button('/x?ask=two'), button('/x?ask=three')])).toEqual(['one', 'two'])
  })
  it('is empty for a page with none, so the generic starters stay', () => {
    expect(pageAsksOf([{ kind: 'Paragraph' }, button('/x', { intent: undefined })])).toEqual([])
  })
})

describe('usePageAsks: follows the widgets on screen', () => {
  const Probe = () => <span data-testid='asks'>{JSON.stringify(usePageAsks())}</span>

  it('is empty with no query client at all (a page that never mounts the cache)', () => {
    const { getByTestId } = render(<Probe />)
    expect(getByTestId('asks').textContent).toBe('[]')
  })
  it('shows the prompt of a mounted button widget and drops it when the widget goes', async () => {
    const client = new QueryClient()
    const Widget = () => {
      useQuery({ queryFn: () => Promise.resolve(button('/x?ask=Why%20is%20this%20slow%3F')), queryKey: ['widgets', '/widgets/btn'] })
      return null
    }
    const tree = (withWidget: boolean) => <QueryClientProvider client={client}><Probe />{withWidget ? <Widget /> : null}</QueryClientProvider>
    const { getByTestId, rerender } = render(tree(false))
    expect(getByTestId('asks').textContent).toBe('[]')
    rerender(tree(true))
    await waitFor(() => expect(getByTestId('asks').textContent).toBe('["Why is this slow?"]'))
    rerender(tree(false))
    await waitFor(() => expect(getByTestId('asks').textContent).toBe('[]'))
  })
})
