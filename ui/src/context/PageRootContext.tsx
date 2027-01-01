/**
 * The page ROOT — the one widget a routed page opens with — and what hangs off it.
 *
 * A page (WidgetPage in the shell, PublicPage outside it) wraps its root WidgetRenderer in
 * `PageRootProvider`. That renderer recognises itself by its endpoint, reports how its read ended,
 * and provides its descendants the page's FRAGMENT EXTRAS: the URL-fragment keys the root declares
 * (`krateo.io/fragment-keys`, see context/pageFragment.ts), with the values the page was opened
 * with. Only a Form's own sends use them (widgets/Form/useSubmitPost.ts); no widget is read with
 * them. It then clears the PageRoot context for everything below it, so a descendant is never taken
 * for the root — not even one that names the same endpoint, which would be a cycle anyway.
 *
 * A NEWER LINK of the page that is already open changes only the hash, so the browser loads nothing:
 * the page starts again by itself with the new values (`useNewLink`).
 *
 * The root itself does not receive the fragment extras: they are declared ON it, so they are known
 * only once its read has answered. Its descendants have them from their first render, because the root
 * provides them in the same render it first draws its children with.
 */
import { QueryClientContext } from '@tanstack/react-query'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { canonicalWidgetEndpoint } from '../hooks/widgetRequest'
import type { Widget } from '../types/Widget'

import { PageActionExtrasProvider } from './PageActionExtrasContext'
import { PageDefaultsProvider } from './PageDefaultsContext'
import { type CapturedFragment, clearFragment, EMPTY_FRAGMENT_EXTRAS, fragmentKeysOf, parseFragment } from './pageFragment'
import { PageLoopNoticeProvider } from './PageLoopNoticeContext'
import { scopeIgnoredOf, usePageScopeReporter } from './PageScopeContext'
import { StaleNoteScope } from './StaleNoteContext'

export interface PageRoot {
  /** The root widget's endpoint — how its renderer recognises itself. */
  readonly endpoint: string
  /** The fragment the page was opened with, captured when the page mounted. */
  readonly fragment: CapturedFragment
  /** The root's read answered with a widget. */
  readonly resolved: (widget: Widget) => void
  /** The root's read failed for good (after its retries), with the HTTP status when there was one. */
  readonly failed: (status: number | undefined) => void
}

const PageRootContext = createContext<PageRoot | null>(null)

/** The page root in scope, or null — below the root (it clears this) and outside any page. */
export const usePageRoot = (): PageRoot | null => useContext(PageRootContext)

/** Provides `null`: the root renderer wraps its descendants in this so none of them is the root. */
export const PageRootReset = ({ children }: { children: ReactNode }) => (
  <PageRootContext.Provider value={null}>{children}</PageRootContext.Provider>
)

const FragmentExtrasContext = createContext<Readonly<Record<string, string>>>(EMPTY_FRAGMENT_EXTRAS)

/**
 * The page's fragment extras, for a Form's own sends only: never put them in a read. Empty (the
 * frozen singleton) almost everywhere.
 */
export const useFragmentExtras = (): Readonly<Record<string, string>> => useContext(FragmentExtrasContext)

export const FragmentExtrasProvider = FragmentExtrasContext.Provider

/**
 * Calls `onNew` with what the address now holds when its hash changes and has a pair `takes` accepts.
 * `hashchange` is fired for a link opened over the same page and never for `history.replaceState`, so
 * clearing the address (clearFragment) does not come back here. Nor is it fired for a link inside the
 * portal, which goes through the router: no page links to itself with new values.
 */
export const useNewLink = (takes: (fragment: CapturedFragment) => boolean, onNew: (fragment: CapturedFragment) => void): void => {
  const latest = useRef({ onNew, takes })
  latest.current = { onNew, takes }
  useEffect(() => {
    const onHashChange = () => {
      const fragment = parseFragment(window.location.hash)
      if (fragment.pairs.size && latest.current.takes(fragment)) { latest.current.onNew(fragment) }
    }
    window.addEventListener('hashchange', onHashChange)
    return () => { window.removeEventListener('hashchange', onHashChange) }
  }, [])
}

/** One opening of the page: the first, or a newer link of it opened in the same tab. */
interface Opening {
  readonly fragment: CapturedFragment
  readonly number: number
}

export const PageRootProvider = ({ children, endpoint, onFailed }: {
  children: ReactNode
  endpoint: string
  /** Told when the root read fails for good — the public page turns a 403 into its own state. */
  onFailed?: (status: number | undefined) => void
}) => {
  // Captured once per opening: when the page mounts (pages are keyed by path, so each page captures
  // its own) and when a newer link arrives, before anything has had the chance to clear it.
  const [opening, setOpening] = useState<Opening>(() => ({ fragment: parseFragment(typeof window === 'undefined' ? '' : window.location.hash), number: 0 }))
  const { fragment } = opening
  /** The opening whose root has answered or failed. */
  const settled = useRef<Opening | null>(null)
  /** The keys the root declares; null until a root has answered. */
  const declared = useRef<string[] | null>(null)
  const hasFailed = useRef(false)
  const queryClient = useContext(QueryClientContext)
  const onFailedRef = useRef(onFailed)
  onFailedRef.current = onFailed
  // Whether this page ignores the header's scope (context/PageScopeContext), told when the root answers and
  // cleared when the page goes, so the next page never inherits it.
  const reportScope = usePageScopeReporter()
  useEffect(() => () => reportScope?.(false), [reportScope])

  // While no root has answered, what it declares is not known, so any pair counts: starting again then
  // costs nothing that is on screen, and after a failure it is the new link's own try.
  useNewLink(({ pairs }) => !declared.current || declared.current.some((key) => pairs.has(key)), (next) => {
    if (hasFailed.current) {
      hasFailed.current = false
      // A failure can be a cached answer (a Status in the body of a 200): forget it, so the root is read again.
      const root = canonicalWidgetEndpoint(endpoint)
      void queryClient?.resetQueries({ predicate: ({ queryKey }) => queryKey[0] === 'widgets' && queryKey[1] === root })
    }
    setOpening(({ number }) => ({ fragment: next, number: number + 1 }))
  })

  const resolved = useCallback((widget: Widget) => {
    hasFailed.current = false
    declared.current = fragmentKeysOf(widget)
    if (settled.current === opening) { return }
    settled.current = opening
    reportScope?.(scopeIgnoredOf(widget))
    // Only the keys the page declared leave the address bar; anything else in the fragment (an
    // anchor, a pair the page does not read) is not this reader's and stays.
    const keys = fragmentKeysOf(widget)
    if (fragment.pairs.size && keys.length) { clearFragment(new Set(keys)) }
  }, [fragment, opening, reportScope])

  const failed = useCallback((status: number | undefined) => {
    hasFailed.current = true
    onFailedRef.current?.(status)
    if (settled.current === opening) { return }
    settled.current = opening
    // No root, so no declaration to honour — and the values can never be read now. Clearing the
    // whole fragment is the one way to be sure a link's inputs do not linger on an error page.
    if (fragment.pairs.size) { clearFragment('all') }
  }, [fragment, opening])

  const value = useMemo<PageRoot>(() => ({ endpoint, failed, fragment, resolved }), [endpoint, failed, fragment, resolved])
  // The key: a new opening mounts everything below anew, so a form starts empty and has its values from its first render.
  // One registry of default extras per page root (PageDefaultsContext): a page's Select cannot leak into another's.
  return <PageRootContext.Provider value={value}><PageDefaultsProvider key={opening.number}><PageActionExtrasProvider><StaleNoteScope page><PageLoopNoticeProvider>{children}</PageLoopNoticeProvider></StaleNoteScope></PageActionExtrasProvider></PageDefaultsProvider></PageRootContext.Provider>
}
