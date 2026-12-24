import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button, Result, Typography } from 'antd'
import { createContext, useContext, useEffect } from 'react'
import { useNavigate } from 'react-router'

import RefChild from '../../components/RefChild'
import type { RefFailure, ResourcesRefs } from '../../types/Widget'

import { safeHref } from './checkboxField'
import styles from './Form.module.css'
import { interpolate, type InterpolationVars } from './postOutcome'

/**
 * A `result` of a Form's `submitPost` response or `fieldChecks` answer: an antd Result that
 * REPLACES the form, its action bar included — a request filed, a link that is dead.
 *
 * `extra` holds its actions: a `button` (antd primary Button) or a `link` (a plain link, after an
 * optional `text`, e.g. "Already have an account?" + "Sign in"). An href must be http(s), mailto or
 * a path on the portal (#716's `safeHref`); any other drops that action. A path navigates inside
 * the app.
 *
 * `items` are widgets drawn inside the Result, under its text and above its actions, named by
 * `resourceRefId` among the Form's `resourcesRefs` (a Card's `items` work the same way). The response,
 * check or missing extras that carries the `result` is what chooses it, so they show only with it.
 */
export interface ResultSpec {
  status: 'success' | 'info' | 'warning' | 'error'
  title: string
  subtitle?: string
  icon?: string
  items?: Array<{ resourceRefId: string }>
  extra?: Array<{ clear?: boolean; kind: 'button' | 'link' | 'reopen'; label: string; href?: string; text?: string }>
}

/** The result with every CR string interpolated — plain text, ready to render. */
export const resolveResult = (spec: ResultSpec, vars: InterpolationVars): ResultSpec => ({
  ...spec,
  extra: spec.extra?.map((action) => ({ ...action, label: interpolate(action.label, vars), text: action.text === undefined ? undefined : interpolate(action.text, vars) })),
  subtitle: spec.subtitle === undefined ? undefined : interpolate(spec.subtitle, vars),
  title: interpolate(spec.title, vars),
})

const RESULT_STATUSES = new Set(['success', 'info', 'warning', 'error'])

/** How many Results deep a child may open: a Form inside a Result may answer with a Result that holds a Form. */
export const MAX_RESULT_DEPTH = 2
const ResultDepth = createContext(0)

/** What a Result needs to draw its `items`: the Form's own references, and the ones the caller may not read or that failed. */
export interface ResultRefs {
  deniedRefIds?: string[] | undefined
  failedRefs?: Record<string, RefFailure> | undefined
  resourcesRefs: ResourcesRefs
}

/**
 * `onReopen`: what a `reopen` action does: the form comes back with what the person had entered, or at its initial values when the action says `clear`. Without it
 * (a result no form can be reopened from) the action is dropped.
 */
export const FormResult = ({ onReopen, refs, result }: { onReopen?: ((clear: boolean) => void) | undefined; refs?: ResultRefs | undefined; result: ResultSpec }): React.ReactNode => {
  const navigate = useNavigate()
  const depth = useContext(ResultDepth)
  const go = (href: string) => (event: React.MouseEvent) => {
    if (!href.startsWith('/')) { return }
    event.preventDefault()
    void navigate(href)
  }
  const actions = (result.extra ?? []).flatMap((action, index) => {
    if (action.kind === 'reopen') {
      return onReopen ? [<Button key={index} onClick={() => { onReopen(action.clear === true) }}>{action.label}</Button>] : []
    }
    const href = safeHref(action.href ?? '')
    if (!href) { return [] }
    if (action.kind === 'button') {
      return [<Button href={href} key={index} onClick={go(href)} type='primary'>{action.label}</Button>]
    }
    return [(
      <Typography.Paragraph className={styles.resultLink} key={index}>
        {action.text ? `${action.text} ` : null}
        <Typography.Link href={href} onClick={go(href)}>{action.label}</Typography.Link>
      </Typography.Paragraph>
    )]
  })
  // A child past the depth limit is dropped, and said once in the console: a Result nested without end is a CR mistake.
  const overDepth = depth >= MAX_RESULT_DEPTH && !!result.items?.length
  useEffect(() => {
    if (overDepth) { console.error(`Form result: its \`items\` are nested more than ${MAX_RESULT_DEPTH} Results deep and are not drawn`) }
  }, [overDepth])
  const children = overDepth || !refs ? [] : (result.items ?? []).map(({ resourceRefId }, index) => (
    <RefChild
      deniedRefIds={refs.deniedRefIds}
      failedRefs={refs.failedRefs}
      key={`${resourceRefId}-${index}`}
      resourceRefId={resourceRefId}
      resourcesRefs={refs.resourcesRefs}
    />
  ))
  const actionsOnly = actions.length ? actions : undefined
  const extra = children.length
    ? (
      <ResultDepth.Provider value={depth + 1}>
        <div className={styles.resultItems}>{children}</div>
        {actions.length ? <div className={styles.resultActions}>{actions}</div> : null}
      </ResultDepth.Provider>
    )
    : actionsOnly
  return (
    <div className={styles.result} role='status'>
      <Result
        extra={extra}
        icon={result.icon ? <span className={styles.resultIcon}><FontAwesomeIcon icon={result.icon as IconProp} /></span> : undefined}
        status={RESULT_STATUSES.has(result.status) ? result.status : 'info'}
        subTitle={result.subtitle}
        title={result.title}
      />
    </div>
  )
}
