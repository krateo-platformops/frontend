import { createElement, Fragment, type ReactNode } from 'react'
import { useTranslation as useReactTranslation } from 'react-i18next'

import type en from './en.json'
import { i18n } from './i18n'
import { type MessageParams, resolveMessage } from './resolve'

/**
 * THE APP'S OWN TEXT (issue #317, step 2): the strings the frontend itself draws, as opposed to the
 * ones a widget CR carries.
 *
 * Every one is a key in `en.json` named `app.<area>.<component>.<purpose>`. The key type is derived
 * from that file, so a key that is not in the catalog does not compile, and `t('app.shell.nope')` is
 * a type error rather than a visible key on a screen. A test closes the other direction: every key in
 * the catalog is used somewhere (src/i18n/chromeKeys.test.ts).
 *
 * Messages are ICU MessageFormat. Interpolated values and plurals go in `params`; text is never
 * assembled by concatenation, because the order of the pieces is the translator's to choose.
 */
export type AppMessageKey = keyof typeof en

/** Format one of the app's own messages. For code that is not a component (a notification, a helper). */
export const t = (key: AppMessageKey, params?: MessageParams): string => resolveMessage(key, { params, source: 'app' })

/**
 * A message with ELEMENTS in it: `{key} to search` with `{ key: <kbd>Enter</kbd> }`.
 *
 * ICU formats strings, and a sentence that holds a `<kbd>`, a link or a bold word still has to be
 * one message, because where the element falls in the sentence is the translator's call. Each name
 * in `nodes` is a placeholder in the message; the message is formatted with a marker in its place
 * and split on the markers (private-use characters, which no message contains), so the elements land exactly where the translation puts them and the
 * rest is plain text. The result renders the same DOM as the JSX it replaces.
 */
export const tRich = (key: AppMessageKey, nodes: Record<string, ReactNode>, params?: MessageParams): ReactNode => {
  const marker = (name: string) => `\uE000${name}\uE000`
  const markers = Object.fromEntries(Object.keys(nodes).map((name) => [name, marker(name)]))
  const text = resolveMessage(key, { params: { ...params, ...markers }, source: 'app' })
  const parts = text.split(/\uE000([^\uE000]*)\uE000/)
  // split with one capture group alternates text, name, text, name, ...
  return parts.map((part, index) => (index % 2 === 0
    ? part
    : createElement(Fragment, { key: `${part}-${index}` }, nodes[part])))
}

/**
 * `t`, for a component: it re-renders when the locale changes. Returns the same `t`, so a component
 * and a helper it calls format identically.
 */
export const useTranslation = (): { t: typeof t; tRich: typeof tRich } => {
  useReactTranslation(undefined, { i18n })
  return { t, tRich }
}
