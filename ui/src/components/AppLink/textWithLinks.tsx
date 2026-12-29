import { Fragment, type ReactNode } from 'react'

import { withTimeTokens } from '../TimeText/withTimeTokens'

import { DataLink } from './AppLink'

/** A link a text names by a placeholder: `{<token>}` in the text becomes `label`, linked to `href`. */
export interface TextLink {
  href: string
  label: string
  token: string
}

const PLACEHOLDER = /^\{[\w-]+\}$/

/**
 * A text with its links in place: each `{<token>}` the text carries, for a token some entry of `links`
 * names, becomes that link (DataLink: a page of this app in the same tab, or its words alone when the
 * person cannot open it; anything else in a new tab); the text between keeps its time tokens. With no
 * links, or none of their placeholders in the text, it is exactly what `withTimeTokens` makes of it.
 * A placeholder with no entry is left as written; an entry whose placeholder is not in the text is not
 * drawn. Shared by PageHeader `subtitleLinks` and Paragraph `textLinks`, so the rule is stated once.
 */
export const textWithLinks = (text: string | undefined, links: readonly TextLink[] | undefined): ReactNode => {
  const byToken = new Map((links ?? []).map((link) => [link.token, link]))
  if (text === undefined || byToken.size === 0) { return withTimeTokens(text) }

  const parts = text.split(/(\{[\w-]+\})/)
  if (!parts.some((part) => byToken.has(part.slice(1, -1)))) { return withTimeTokens(text) }

  return parts.map((part, index) => {
    const link = PLACEHOLDER.test(part) ? byToken.get(part.slice(1, -1)) : undefined
    return link
      ? <DataLink href={link.href} key={index}>{link.label}</DataLink>
      : <Fragment key={index}>{withTimeTokens(part)}</Fragment>
  })
}
