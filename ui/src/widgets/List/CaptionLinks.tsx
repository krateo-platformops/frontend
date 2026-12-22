import { Fragment, type ReactNode } from 'react'

import { findAction } from '../../components/RowActions/RowActions'
import type { WidgetActions } from '../../types/Widget'

import type { ItemTemplate, ResolvedRow } from './itemTemplate'
import styles from './ListView.module.css'
import RowSideLink from './RowSideLink'

/** An `actionId` the Listy does not define is reported once per id, not on every paint. */
const warned = new Set<string>()

/**
 * A caption word that runs one of the Listy's actions (`subPrimaryTextLinks[].actionId`), with the item as payload: a button drawn
 * as a link, its own tab stop, whose click never reaches the tile. An action the Listy does not define, or whose resource the caller
 * may not use, is plain text: the word stays, the control does not.
 */
const ActionWord = ({ actionId, actions, deniedRefIds, fire, text }: {
  actionId: string
  actions?: WidgetActions
  deniedRefIds?: string[]
  fire: () => void
  text: string
}) => {
  const action = findAction(actions, actionId)
  if (!action) {
    if (!warned.has(actionId)) {
      warned.add(actionId)
      console.warn(`Listy caption link: the action "${actionId}" is not in this widget's actions; its words are drawn as text.`)
    }
    return <>{text}</>
  }
  const refId = 'resourceRefId' in action ? action.resourceRefId : undefined
  if (refId && deniedRefIds?.includes(refId)) { return <>{text}</> }
  return (
    <button
      className={`${styles.sideLink} ${styles.actionWord}`}
      onClick={(event) => {
        event.stopPropagation()
        fire()
      }}
      type='button'
    >
      {text}
    </button>
  )
}

/**
 * A statistic tile's caption. With `subPrimaryTextLinks` each `{token}` an entry names becomes that link (a token whose entry
 * did not resolve is dropped) and the text between is drawn by `textNode`; with none the caption is `plain`, as it always was.
 */
const CaptionLinks = ({ actions, deniedRefIds, fire, go, plain, row, template, textNode }: {
  actions?: WidgetActions
  deniedRefIds?: string[]
  /** Runs the action `actionId` with the tile's item. */
  fire: (actionId: string) => void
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
    if (!link) { return null }
    const { actionId } = link
    if (actionId) {
      const run = () => { fire(actionId) }
      return <ActionWord actionId={actionId} actions={actions} deniedRefIds={deniedRefIds} fire={run} key={index} text={link.text} />
    }
    return link.to ? <RowSideLink go={go} key={index} link={{ text: link.text, to: link.to }} /> : null
  })
}

export default CaptionLinks
