/**
 * Whether the page on screen ignores the header's scope (the namespace / project selector).
 *
 * A page says so on its root widget: `krateo.io/scope-ignored: "true"`. The selector then shows disabled with
 * its reason, instead of offering a choice the page would not honour. Only an explicit "true" counts: a page
 * that says nothing is taken to use the scope, as every page did before the annotation existed.
 *
 * The page root (PageRootContext) reports into this when its read answers, and resets it when the page goes,
 * so the next page never inherits it. Outside the shell (a public page) there is no provider, and reporting
 * is a no-op.
 */
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react'

import type { Widget } from '../types/Widget'

export const SCOPE_IGNORED_ANNOTATION = 'krateo.io/scope-ignored'

/** True when the root widget declares that its page ignores the header's scope. */
export const scopeIgnoredOf = (widget: Widget | undefined): boolean => {
  const annotations = (widget?.metadata as { annotations?: Record<string, unknown> } | undefined)?.annotations
  return annotations?.[SCOPE_IGNORED_ANNOTATION] === 'true'
}

interface PageScope {
  readonly ignored: boolean
  readonly setIgnored: (ignored: boolean) => void
}

const PageScopeContext = createContext<PageScope | null>(null)

export const PageScopeProvider = ({ children }: { children: ReactNode }) => {
  const [ignored, setIgnored] = useState(false)
  const value = useMemo(() => ({ ignored, setIgnored }), [ignored])
  return <PageScopeContext.Provider value={value}>{children}</PageScopeContext.Provider>
}

/** Whether the current page ignores the scope. False outside the shell. */
export const usePageScopeIgnored = (): boolean => useContext(PageScopeContext)?.ignored ?? false

/** The reporter the page root uses; undefined outside the shell. */
export const usePageScopeReporter = (): ((ignored: boolean) => void) | undefined => useContext(PageScopeContext)?.setIgnored
