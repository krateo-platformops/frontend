/**
 * The page's ACTION EXTRAS: small values an action hands the other widgets of its page from its answer
 * (`onSuccessSetExtras` / `onErrorSetExtras`), such as whether a connection test passed.
 *
 * They live in page memory only. Never in the address bar or the history, never in storage, and never
 * in a request URL: a widget that carries any reads through POST /call/read with the extras in the body
 * (hooks/useWidgetQuery), because an answer can echo an address or a name nobody wants in a server log.
 * One registry per page root (PageRootProvider mounts it), so leaving the page drops them all; a drawer
 * has none (PageActionExtrasReset), so an action in a drawer sets nothing here.
 *
 * Bounded: each value is cut at MAX_VALUE_LENGTH characters and at most MAX_KEYS keys are kept, so a
 * long result belongs in a stored object the sibling reads, not here. With none set the extras of every
 * widget, which is its react-query key, are byte-identical to what they were before this existed.
 */
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react'

import type { ActionFailure } from '../hooks/actionFailure'

export type ActionExtras = Readonly<Record<string, string>>

/** The frozen "no action extras" value: one object, so "nothing" never re-keys a query. */
export const EMPTY_ACTION_EXTRAS: ActionExtras = Object.freeze({})

export const MAX_VALUE_LENGTH = 512
export const MAX_KEYS = 16

/** Names snowplow reserves (a RESTAction's `slice`, and the default `errorKey`): a read carrying one is refused with a 400, so none is ever held. */
export const RESERVED_KEYS: readonly string[] = ['slice', 'error']

/** A key a page may carry: plain identifier characters, nothing a URL or jq would interpret. */
const KEY_SHAPE = /^[A-Za-z0-9_.-]{1,64}$/

/** A value as the text it is kept as: a string, number or boolean as written; anything else as its JSON text. */
export const extraText = (value: unknown): string | undefined => {
  if (value === undefined) { return undefined }
  const text = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : JSON.stringify(value)
  return text === undefined ? undefined : text.slice(0, MAX_VALUE_LENGTH)
}

/** What `previous` becomes when `values` are set: the bounded merge. Same object back when nothing changes. */
export const withExtras = (previous: ActionExtras, values: Readonly<Record<string, unknown>>): ActionExtras => {
  const next: Record<string, string> = { ...previous }
  for (const [key, value] of Object.entries(values)) {
    const text = KEY_SHAPE.test(key) && !RESERVED_KEYS.includes(key) ? extraText(value) : undefined
    if (text === undefined) { continue }
    if (!(key in next) && Object.keys(next).length >= MAX_KEYS) { continue }
    next[key] = text
  }
  const same = Object.keys(next).length === Object.keys(previous).length && Object.entries(next).every(([key, value]) => previous[key] === value)
  if (same) { return previous }
  return Object.keys(next).length ? Object.freeze(next) : EMPTY_ACTION_EXTRAS
}

/** What `previous` becomes when `keys` are cleared (all of them when `keys` is absent). Same object back when none was set. */
export const withoutExtras = (previous: ActionExtras, keys?: readonly string[]): ActionExtras => {
  const doomed = (keys ?? Object.keys(previous)).filter((key) => key in previous)
  if (!doomed.length) { return previous }
  const rest = Object.fromEntries(Object.entries(previous).filter(([key]) => !doomed.includes(key)))
  return Object.keys(rest).length ? Object.freeze(rest) : EMPTY_ACTION_EXTRAS
}

/**
 * How the last submit of each Form of this page ended when it was refused, kept with the page's extras so that it outlives
 * the reread an extra causes: the Form stays mounted through it (hooks/previousAnswer) unless the reread fails, which draws an error in its place.
 * Page memory only, like the extras: dropped when the page is left, never in a URL or a request, and held in a ref, because
 * nothing on the page may read again because a refusal was written. At most MAX_KEYS Forms are kept, the oldest dropped first.
 */
export interface FormRefusals {
  /** The refusal the Form with this identity last showed, or null when it has none (or on a page that keeps none). */
  readonly read: (formId: string) => ActionFailure | null
  /** Keep this Form's refusal, or forget it with null. */
  readonly write: (formId: string, failure: ActionFailure | null) => void
}

const NO_REFUSALS: FormRefusals = { read: () => null, write: () => undefined }

interface Registry {
  readonly refusals: FormRefusals
  readonly extras: ActionExtras
  readonly set: (values: Readonly<Record<string, unknown>>) => void
  readonly clear: (keys?: readonly string[]) => void
}

const PageActionExtrasContext = createContext<Registry | null>(null)

/** Provides no registry: a drawer's actions set nothing on the page, and its widgets read none. */
export const PageActionExtrasReset = ({ children }: { children: ReactNode }) => (
  <PageActionExtrasContext.Provider value={null}>{children}</PageActionExtrasContext.Provider>
)

export const PageActionExtrasProvider = ({ children }: { children: ReactNode }) => {
  const [extras, setExtras] = useState<ActionExtras>(EMPTY_ACTION_EXTRAS)
  const set = useCallback((values: Readonly<Record<string, unknown>>) => { setExtras((previous) => withExtras(previous, values)) }, [])
  const clear = useCallback((keys?: readonly string[]) => { setExtras((previous) => withoutExtras(previous, keys)) }, [])
  const held = useRef(new Map<string, ActionFailure>())
  const refusals = useMemo<FormRefusals>(() => ({
    read: (formId) => held.current.get(formId) ?? null,
    write: (formId, failure) => {
      held.current.delete(formId)
      if (!failure) { return }
      held.current.set(formId, failure)
      const oldest = held.current.size > MAX_KEYS ? held.current.keys().next().value : undefined
      if (oldest !== undefined) { held.current.delete(oldest) }
    },
  }), [])
  const value = useMemo<Registry>(() => ({ clear, extras, refusals, set }), [clear, extras, refusals, set])
  return <PageActionExtrasContext.Provider value={value}>{children}</PageActionExtrasContext.Provider>
}

/** The action extras this page holds. Empty (the frozen singleton) outside a page root and on every page with none. */
export const usePageActionExtras = (): ActionExtras => useContext(PageActionExtrasContext)?.extras ?? EMPTY_ACTION_EXTRAS

/** Set and clear them. Both do nothing outside a page root (a drawer). */
export const usePageActionExtrasWriter = (): { clear: (keys?: readonly string[]) => void; set: (values: Readonly<Record<string, unknown>>) => void } => {
  const registry = useContext(PageActionExtrasContext)
  return useMemo(() => ({ clear: registry?.clear ?? (() => undefined), set: registry?.set ?? (() => undefined) }), [registry?.clear, registry?.set])
}

/** The refusals of this page's Forms. Keeps none outside a page root (a drawer's Form is not read again by an extra). */
export const useFormRefusals = (): FormRefusals => useContext(PageActionExtrasContext)?.refusals ?? NO_REFUSALS
