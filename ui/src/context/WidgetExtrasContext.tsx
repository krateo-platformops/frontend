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
 * an action with no `extras`, are keyed byte-for-byte as before. A drawer or modal does NOT inherit
 * another one's extras: each is mounted by the shell, not inside the other.
 *
 * The same boundary resets the page's DEFAULT extras (context/PageDefaultsContext): inside a drawer or modal
 * the row's extras apply and the page's defaulted Selects neither feed nor are read, so a row's drawer never
 * reads the page's `month=<default>`. One place, so the drawer and the modal cannot differ.
 *
 * A FLEX ITEM can hand its child extras too (`items[].extras`, ItemExtrasProvider): the same envelope, the same precedence and
 * the same reach (the child and everything under it). It is part of the page, not a page of its own, so it resets nothing, and
 * it ADDS to the extras it stands in (a drawer's): of two values for one key the nearer one wins.
 */
import { createContext, type ReactNode, useContext, useMemo } from 'react'

import { PageActionExtrasReset } from './PageActionExtrasContext'
import { PageDefaultsReset } from './PageDefaultsContext'

export const NO_SCOPE_EXTRAS: Readonly<Record<string, unknown>> = Object.freeze({})

const WidgetExtrasContext = createContext<Readonly<Record<string, unknown>>>(NO_SCOPE_EXTRAS)

export const WidgetExtrasProvider = ({ children, extras }: { children: ReactNode; extras: Readonly<Record<string, unknown>> | undefined }) => (
  <PageDefaultsReset>
    <PageActionExtrasReset>
      <WidgetExtrasContext.Provider value={extras ?? NO_SCOPE_EXTRAS}>{children}</WidgetExtrasContext.Provider>
    </PageActionExtrasReset>
  </PageDefaultsReset>
)

export const useScopeExtras = (): Readonly<Record<string, unknown>> => useContext(WidgetExtrasContext)

export const ItemExtrasProvider = ({ children, extras }: { children: ReactNode; extras: Readonly<Record<string, string>> }) => {
  const outer = useScopeExtras()
  // One object while the values are the same: a container that is read again with the same answer re-keys nothing below it.
  const written = JSON.stringify(extras)
  const value = useMemo(() => ({ ...outer, ...JSON.parse(written) as Record<string, string> }), [outer, written])
  return <WidgetExtrasContext.Provider value={value}>{children}</WidgetExtrasContext.Provider>
}
