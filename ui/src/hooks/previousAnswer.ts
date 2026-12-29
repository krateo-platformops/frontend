/**
 * WHEN A WIDGET KEEPS ITS PREVIOUS ANSWER ON SCREEN while it reads the new one.
 *
 * Every address parameter but `tab` is part of each widget's read key, so one filter re-keys every widget on the
 * page. A new key has no data, and a widget without data draws its loading state in place of itself: the filter box
 * was drawn anew and what had been typed in it was lost.
 *
 * The previous answer is kept only when the two reads differ in the query string alone (or in such a value, below): same widget, same server
 * page, same route path, same person and the same inputs from everywhere else (`scope`). Never across objects, and
 * never a failed or refused answer. While it is shown the widget is marked busy and writes nothing.
 *
 * A value an action handed the page (`onSuccessSetExtras`, `onErrorSetExtras`, `clearExtrasOnEdit`) counts like the query
 * string: it re-keys every widget of the page too, and with the containers' loading states the form that started the
 * action was drawn anew and what was typed in it was lost.
 */
export interface PreviousRead {
  readonly meta?: Record<string, unknown> | undefined
  readonly queryKey: readonly unknown[]
  readonly state: { readonly status: string }
}

export const keepsPreviousAnswer = (previous: PreviousRead | undefined, queryKey: readonly unknown[], scope: string): boolean =>
  !!previous
  && previous.state.status === 'success'
  && previous.meta?.addressScope === scope
  // Same endpoint and same server page; the extras (index 2) are what may differ.
  && previous.queryKey[1] === queryKey[1]
  && previous.queryKey[3] === queryKey[3]
  && previous.queryKey[2] !== queryKey[2]
