import { Fragment, type ReactNode } from 'react'

import type { ItemTemplate, ResolvedRow } from './itemTemplate'
import RowSideLink from './RowSideLink'

/**
 * A statistic tile's caption. With `subPrimaryTextLinks` each `{token}` an entry names becomes that link (a token whose entry
 * did not resolve is dropped) and the text between is drawn by `textNode`; with none the caption is `plain`, as it always was.
 */
const CaptionLinks = ({ go, plain, row, template, textNode }: {
  go: (path: string) => void
  plain: ReactNode
  row: ResolvedRow
  template: ItemTemplate
  textNode: (text: string) => ReactNode
}) => {
  const tokens = new Set((template.subPrimaryTextLinks ?? []).map((link) => link.token))
  if (tokens.size === 0) { return plain }
  return row.subPrimaryText.split(/(\{[\w-]+\})/).map((part, index) => {
    const token = /^\{[\w-]+\}$/.test(part) ? part.slice(1, -1) : undefined
    if (token === undefined || !tokens.has(token)) { return <Fragment key={index}>{textNode(part)}</Fragment> }
    const link = row.subPrimaryLinks[token]
    return link ? <RowSideLink go={go} key={index} link={link} /> : null
  })
}

export default CaptionLinks
