/**
 * The page's own questions for Agentiko. A page that wants to suggest something says it with the button it already has: a Button with
 * `intent: agentiko` whose navigate action carries `?ask=<prompt>`. The empty rail offers those prompts, from the buttons that are on
 * the screen now, before its generic ones. The rail names no page: a page without such a button changes nothing.
 *
 * A prompt is text the page wrote, and may hold the page's own data (a composition's name): the button would send the same text.
 * It is cut at MAX_ASK_CHARS with a visible ellipsis, and what is shown is what is sent. A suggestion is a prompt the person sends by
 * clicking it; it never runs an action.
 */

import { QueryClientContext } from '@tanstack/react-query'
import { useContext, useSyncExternalStore } from 'react'

import { asRecord, unwrapWidget } from './useAgentikoContext'

/** How many page prompts the rail offers. */
export const MAX_PAGE_ASKS = 2
/** The longest prompt offered, ellipsis included. */
export const MAX_ASK_CHARS = 120

const askOfPath = (path: string): string | null => {
  try {
    return new URL(path, 'http://portal.invalid').searchParams.get('ask')
  } catch {
    return null
  }
}

/** The prompt, trimmed and cut where it is too long (the cut is shown). Empty text is no prompt. */
export const boundedAsk = (ask: string): string | null => {
  const text = ask.trim().replace(/\s+/g, ' ')
  if (text === '') { return null }
  return text.length > MAX_ASK_CHARS ? `${text.slice(0, MAX_ASK_CHARS - 1).trimEnd()}…` : text
}

/** The prompts of ONE widget: only a Button with `intent: agentiko`, only its navigate actions. */
export const asksOfWidget = (data: unknown): string[] => {
  const root = asRecord(unwrapWidget(data))
  if (root?.kind !== 'Button') { return [] }
  const widgetData = asRecord(asRecord(root.status)?.widgetData) ?? asRecord(asRecord(root.spec)?.widgetData)
  if (widgetData?.intent !== 'agentiko') { return [] }
  const found: string[] = []
  for (const list of Object.values(asRecord(widgetData.actions) ?? {})) {
    if (!Array.isArray(list)) { continue }
    for (const entry of list) {
      const action = asRecord(entry)
      if (action?.type !== 'navigate' || typeof action.path !== 'string') { continue }
      const ask = askOfPath(action.path)
      const bounded = ask === null ? null : boundedAsk(ask)
      if (bounded !== null) { found.push(bounded) }
    }
  }
  return found
}

/** At most MAX_PAGE_ASKS different prompts from the widgets given, in their order. */
export const pageAsksOf = (widgets: readonly unknown[]): string[] => {
  const all: string[] = []
  for (const data of widgets) {
    for (const ask of asksOfWidget(data)) {
      if (!all.includes(ask)) { all.push(ask) }
    }
  }
  return all.slice(0, MAX_PAGE_ASKS)
}

const NONE = '[]'

/**
 * The prompts of the Agentiko buttons on screen now: the widgets with a mounted observer, as the page context reads them. It follows
 * the widget cache (an event, no timer) and is empty where there is no query client.
 */
export const usePageAsks = (): string[] => {
  const queryClient = useContext(QueryClientContext)
  const snapshot = useSyncExternalStore(
    (notify) => (queryClient ? queryClient.getQueryCache().subscribe(notify) : () => undefined),
    () => (queryClient
      ? JSON.stringify(pageAsksOf(queryClient.getQueryCache().findAll({ queryKey: ['widgets'], type: 'active' }).map((query) => query.state.data)))
      : NONE),
  )
  return JSON.parse(snapshot) as string[]
}
