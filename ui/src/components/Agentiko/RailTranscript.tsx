/**
 * How ONE turn renders in the rail: the message bubble, and above an assistant answer its run
 * timeline (RunTimeline.tsx) — what the agent did, live and after, including a kagent HITL approval
 * as a step of the turn that asked for it.
 *
 * Split out of AgentikoRail.tsx, which owns the rail shell (head / body / builder) and
 * the width behaviour. Everything here is presentational and prop-driven.
 */

import { Link, useInRouterContext } from 'react-router'

import { useTranslation } from '../../i18n'
import SafeMarkdown from '../SafeMarkdown/SafeMarkdown'

import { isRefusedChip } from './actionBridge'
import styles from './AgentikoRail.module.css'
import { ClaimNotice } from './ClaimNotice'
import { FailureNotice } from './FailureNotice'
import { CheckIcon, RefusedIcon } from './icons'
import { portalRoute } from './portalRoute'
import RailPublishStages from './RailPublishStages'
import type { RunApproval } from './RunTimeline'
import { RunTimeline } from './RunTimeline'
import type { AgentikoMessage } from './types'

export interface MessageBubbleProps {
  message: AgentikoMessage
  onRetryClaims: (messageId: string) => void
  /** Ask the question of a failed turn again (the notice's "Try again"). */
  onTryAgain?: () => void
  /** Sign in again (the notice's button when the session has ended). */
  onSignIn?: () => void
  streaming: boolean
  /** The pending approval, on the one turn that paused for it. */
  approval?: RunApproval
  /** The decision recorded after this turn's approval, if it paused for one earlier. */
  approvalOutcome?: string
  /** Stop this turn and ask its question again (the run timeline's stall state). */
  onAskAgain?: () => void
}

/** A sentence with `path` spans drawn as code: an address the portal has no title for. */
const withCode = (text: string) => text.split(/`([^`]+)`/).map((part, at) => (at % 2 ? <code key={at}>{part}</code> : part))

/** The one-click way to run a navigate the one-action rule kept out: the person's own click, so it is theirs to make. */
const OpenPageLink = ({ route, title }: { route: string; title?: string }) => {
  const { t } = useTranslation()
  const inRouter = useInRouterContext()
  const [path] = route.split(/[?#]/)
  const label = title ? t('app.agentiko.navigate.open-page', { page: title }) : <>{t('app.agentiko.navigate.open-page', { page: '\u0000' }).split('\u0000').flatMap((part, at) => (at ? [<code key='path'>{path}</code>, part] : [part]))}</>
  return inRouter
    ? <Link className={styles.apEvLink} to={route}>{label}</Link>
    : <a className={styles.apEvLink} href={route}>{label}</a>
}

/** A link an action carries: one of the portal's own pages opens in the app, anything else in a new tab. */
const ActionLink = ({ label, url }: { label: string; url: string }) => {
  const inRouter = useInRouterContext()
  const route = portalRoute(url, window.location.origin)
  const className = `${styles.apEvLink} ${styles.apActLabel}`
  if (route === null) { return <a className={className} href={url} rel='noreferrer' target='_blank'>{label}</a> }
  return inRouter ? <Link className={className} to={route}>{label}</Link> : <a className={className} href={route}>{label}</a>
}

export const MessageBubble = ({ approval, approvalOutcome, message, onAskAgain, onRetryClaims, onSignIn, onTryAgain, streaming }: MessageBubbleProps) => {
  const { t } = useTranslation()
  if (message.role === 'user') {
    return <div className={`${styles.apMsg} ${styles.apMsgUser}`}>{message.text}</div>
  }
  const hasRun = Boolean(message.streaming || message.evidence || message.approvalAt)
  return (
    <div className={`${styles.apMsg} ${styles.apMsgBot} ${hasRun ? styles.apMsgBotRun : ''}`}>
      {/* The work leads into the answer: one card above it, folded once the answer has landed. */}
      {hasRun ? <RunTimeline approval={approval} approvalOutcome={approvalOutcome} message={message} onAskAgain={onAskAgain} /> : null}
      {/* Render the assistant's markdown properly (bold / lists / headings / inline code). The old
          renderInline only handled `code` spans, so everything else (**bold**, `-` lists, `##`) showed
          as RAW markdown characters. react-markdown emits NO raw HTML by default, and sanitizeChatText
          has already stripped any code/YAML blocks the agent shouldn't show. */}
      <div className={styles.apMd}><SafeMarkdown>{message.text}</SafeMarkdown></div>
      {message.publishClaim ? <RailPublishStages claim={message.publishClaim} /> : null}
      {message.actions?.map((action, index) => (
        <div className={styles.apAct} data-outcome={isRefusedChip(action) ? 'refused' : 'applied'} key={`act-${index}`}>
          {/* A refusal never wears the applied check: it would read as success when nothing ran. */}
          {isRefusedChip(action)
            ? <RefusedIcon className={styles.apActRefused} />
            : <CheckIcon className={styles.apActCheck} />}
          {action.url
            ? <ActionLink label={action.label} url={action.url} />
            : <span className={styles.apActLabel}>{withCode(action.label)}</span>}
          {action.navigateTo ? <OpenPageLink route={action.navigateTo} title={action.pageTitle} /> : null}
          {action.readOnly ? <span className={styles.apActRo}>{t('app.agentiko.transcript.read-only')}</span> : null}
        </div>
      ))}
      <ClaimNotice disabled={streaming} message={message} onRetry={onRetryClaims} />
      <FailureNotice disabled={streaming} message={message} onSignIn={onSignIn} onTryAgain={onTryAgain} />
    </div>
  )
}
