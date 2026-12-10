/**
 * THE REQUEST EXTRAS A DRAWER OR MODAL HANDS EVERY WIDGET INSIDE IT.
 *
 * A row action of a Table or List can open a drawer or a modal and name the row fields it passes on
 * (`extras` of the action, hooks/actionNavigate.ts `rowExtras`). The widget it opens is usually not
 * one widget but a tree: a Flex holding a Descriptions and the Form that prefills from the row. Each
 * of them is read by its own `useWidgetQuery`, so the extras are provided here, by the drawer or
 * modal, to its WHOLE subtree, the way the open page's route and query reach every widget on a page.
 *
 * Precedence in the envelope (hooks/useWidgetQuery.ts buildExtrasParam): these are CALLER extras, so they
 * win over the page's route params, the identity and the query string, being the nearer and more
 * specific context, and lose only to a caller's own `extras` option (the command palette's search term).
 *
 * The default is one frozen empty object, so a tree outside any drawer or modal, and a drawer opened by
 * an action with no `extras`, are keyed byte-for-byte as before. Providers NEST: a child that a
 * resourcesRefs item gives its own `extras` (components/WidgetRenderer) is read with the enclosing
 * subtree's extras and its own over them, so on a shared key the item's wins.
 *
 * The same boundary resets the page's DEFAULT extras (context/PageDefaultsContext): inside a drawer or modal
 * the row's extras apply and the page's defaulted Selects neither feed nor are read, so a row's drawer never
 * reads the page's `month=<default>`. One place, so the drawer and the modal cannot differ.
 */
import { createContext, type ReactNode, useContext, useMemo } from 'react'

import { PageDefaultsReset } from './PageDefaultsContext'

export const NO_SCOPE_EXTRAS: Readonly<Record<string, unknown>> = Object.freeze({})

const WidgetExtrasContext = createContext<Readonly<Record<string, unknown>>>(NO_SCOPE_EXTRAS)

/**
 * Provides `extras` to the subtree, MERGED over what an enclosing provider already gives it: the inner
 * wins on a shared key, as snowplow's inline `rendered` child does (item extras over inherited ones).
 * With nothing to add it provides the outer value as it is, so the identity does not change. It does
 * NOT touch the page's default extras: a child of a page keeps the page's defaulted Selects.
 */
export const ItemExtrasProvider = ({ children, extras }: { children: ReactNode; extras: Readonly<Record<string, unknown>> | undefined }) => {
  const outer = useContext(WidgetExtrasContext)
  const value = useMemo(
    () => (extras && Object.keys(extras).length > 0 ? Object.freeze({ ...outer, ...extras }) : outer),
    [outer, extras],
  )
  return <WidgetExtrasContext.Provider value={value}>{children}</WidgetExtrasContext.Provider>
}

/** The boundary of a drawer or modal: its extras merged as above, and the page's defaults reset. */
export const WidgetExtrasProvider = ({ children, extras }: { children: ReactNode; extras: Readonly<Record<string, unknown>> | undefined }) => (
  <PageDefaultsReset>
    <ItemExtrasProvider extras={extras}>{children}</ItemExtrasProvider>
  </PageDefaultsReset>
)

export const useScopeExtras = (): Readonly<Record<string, unknown>> => useContext(WidgetExtrasContext)
