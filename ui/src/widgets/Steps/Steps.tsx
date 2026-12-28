import { useRef } from 'react'
import { Link } from 'react-router'

import TimeText from '../../components/TimeText/TimeText'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import WidgetRenderer from '../../components/WidgetRenderer'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { t } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { getEndpointUrl } from '../../utils/utils'
import { useAnyFormNotOffered, useFormResultPhase } from '../Form/resultPhase'
import { useAnyFormReviewing } from '../Form/reviewPhase'

import { hasDetails, type StepItem, stepLayout, type StepLayout, type StepState, stepStates } from './stepLayout'
import styles from './Steps.module.css'
import type { Steps as WidgetType } from './Steps.type'

export type StepsWidgetData = WidgetType['spec']['widgetData']

/**
 * The text above a step's title: `Step N · who · Now`, `Step N ✓`, `Step N · Failed`. The words are the catalog's, in
 * the viewer's language. "Who" is written only when the page gives it; a page's own text (a time, say) replaces `Step N`.
 */
const eyebrowOf = (item: StepItem, index: number, state: StepState): string => {
  const number = index + 1
  const now = state === 'process'
  const word = (now && t('app.widgets.steps.now')) || (state === 'error' && t('app.widgets.steps.failed')) || undefined
  if (!item.eyebrow && !item.who) {
    if (now) { return t('app.widgets.steps.step-n-now', { n: number }) }
    return state === 'error' ? t('app.widgets.steps.step-n-failed', { n: number }) : t('app.widgets.steps.step-n', { n: number })
  }
  return [item.eyebrow ?? t('app.widgets.steps.step-n', { n: number }), item.who, word].filter(Boolean).join(' · ')
}

const StepsTrail = ({ resourcesRefs, uid, widgetData }: WidgetProps<StepsWidgetData>) => {
  const { current, items = [], narrow, orientation, percent, resultCurrent, reviewCurrent, status } = widgetData
  const { ref, width } = useMeasuredWidth<HTMLDivElement>()
  // A wizard whose last step is a Form's Review: while that review shows, the header says so.
  const formReviewing = useAnyFormReviewing()
  // A wizard whose Form ended in a Result ("Check your inbox"): the header says which step that is. A Result that
  // is a warning or an error never moves the trail: the current step stays and is marked failed.
  const resultPhase = useFormResultPhase()
  const failed = resultPhase === 'failed' && resultCurrent !== undefined
  const followed = [resultPhase === 'ok' ? resultCurrent : undefined, formReviewing ? reviewCurrent : undefined].find((step) => step !== undefined)
  const active = followed ?? current ?? 0

  const states = stepStates({ active, failed, items, status })
  // The layout drawn last time, so the limit between across and down has a margin and does not flip (stepLayout).
  const drawn = useRef<StepLayout | undefined>(undefined)
  const layout = stepLayout({ hasNow: states.includes('process') || states.includes('error'), items, narrow, orientation, previous: drawn.current, width })
  drawn.current = layout

  // What goes under a step's title: its description, its link (a finished wizard step's way back,
  // "Change blueprint"), and an inline widget. The step itself stays unclickable, so only the
  // words that say what happens navigate.
  const body = ({ description, link, resourceRefId, time }: StepItem, index: number) => {
    // The description, then the time after it: "Last heard 3 minutes ago".
    const text = time
      ? <span>{withTimeTokens(description)}{description && ' '}<TimeText form={time.format ?? 'ago'} value={time.value} /></span>
      : withTimeTokens(description)
    const endpoint = resourceRefId ? getEndpointUrl(resourceRefId, resourcesRefs) : undefined
    const linkNode = link
      ? <Link className={styles.link} to={link.navigateTo}>{link.label}</Link>
      : undefined
    if (!endpoint && !linkNode) { return text }
    return (
      <span className={styles.descriptionStack}>
        {text}
        {linkNode}
        {endpoint && <WidgetRenderer key={`${uid}-step-${index}`} widgetEndpoint={endpoint} />}
      </span>
    )
  }

  const label = t('app.widgets.steps.aria-label')
  // The widget draws no frame of its own: it sits in whatever card the page gives it.
  const wrap = (children: React.ReactNode) => <div ref={ref}>{children}</div>

  if (layout === 'thin') {
    // Steps that are only titles: a bar each, the title under it. The state is said in words too (a mark, bold),
    // never by colour alone, and a screen reader hears it with the share of the step in progress.
    return wrap(
      <ol aria-label={label} className={styles.thinRow} key={uid}>
        {items.map((item, index) => {
          const state = states[index]
          const now = state === 'process' || state === 'error'
          const share = state === 'process' && percent !== undefined ? Math.min(100, Math.max(0, percent)) : undefined
          const said = {
            error: t('app.widgets.steps.failed'),
            finish: t('app.widgets.steps.done'),
            process: t('app.widgets.steps.now'),
            wait: t('app.widgets.steps.not-started'),
          }[state]
          return (
            <li
              aria-current={now ? 'step' : undefined}
              className={`${styles.thinStep} ${styles[`bar-${state}`]}`}
              data-status={state}
              key={`${uid}-thin-${index}`}
            >
              <span aria-hidden className={styles.thinTrack}>
                <span className={styles.thinFill} style={share === undefined ? undefined : { width: `${share}%` }} />
              </span>
              <span className={styles.thinTitle}>
                {state === 'finish' && <span aria-hidden>✓ </span>}
                {state === 'error' && <span aria-hidden>✗ </span>}
                {withTimeTokens(item.title)}
              </span>
              <span className={styles.srOnly}>
                {said}{share !== undefined && `, ${t('app.widgets.steps.percent-done', { n: Math.round(share) })}`}
              </span>
            </li>
          )
        })}
      </ol>,
    )
  }

  if (layout === 'compact') {
    // One line of thin bars and the current step only: its number out of all, its title, and what it carries.
    const at = Math.max(0, states.findIndex((state) => state === 'process' || state === 'error'))
    const item = items[at]
    return wrap(
      <div className={styles.compact} key={uid}>
        <ol aria-label={label} className={styles.thin}>
          {items.map((own, index) => (
            <li
              aria-current={index === at ? 'step' : undefined}
              className={`${styles.thinBar} ${styles[`bar-${states[index]}`]}`}
              data-status={states[index]}
              key={`${uid}-bar-${index}`}
            >
              <span className={styles.srOnly}>{eyebrowOf(own, index, states[index])}: {withTimeTokens(own.title)}</span>
            </li>
          ))}
        </ol>
        {item && (
          <p className={`${styles.compactText} ${styles[`bar-${states[at]}`]}`}>
            <span className={styles.barEyebrow}>{t('app.widgets.steps.step-n-of', { n: at + 1, total: items.length })}{states[at] === 'error' && ` · ${t('app.widgets.steps.failed')}`}</span>
            <span className={styles.barTitle}>{withTimeTokens(item.title)}{item.subTitle && <span className={styles.barSubTitle}>{item.subTitle}</span>}</span>
            {hasDetails(item) && <span className={styles.barDescription}>{body(item, at)}</span>}
          </p>
        )}
      </div>,
    )
  }

  return wrap(
    <ol aria-label={label} className={`${styles.bars} ${styles[layout]}`} key={uid} style={layout === 'across' ? { gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` } : undefined}>
      {items.map((item, index) => {
        const state = states[index]
        return (
          <li
            aria-current={state === 'process' || state === 'error' ? 'step' : undefined}
            className={`${styles.bar} ${styles[`bar-${state}`]}`}
            data-status={state}
            key={`${uid}-bar-${index}`}
          >
            <span className={styles.barEyebrow}>
              {eyebrowOf(item, index, state)}
              {state === 'finish' && <span aria-label={t('app.widgets.steps.done')}> ✓</span>}
            </span>
            <span className={styles.barTitle}>
              {withTimeTokens(item.title)}
              {item.subTitle && <span className={styles.barSubTitle}>{item.subTitle}</span>}
            </span>
            {hasDetails(item) && <span className={styles.barDescription}>{body(item, index)}</span>}
          </li>
        )
      })}
    </ol>,
  )
}

/**
 * A trail above a Form that is not offered (a checkbox's `withoutLinkResult` took the form's place) has no step to show: whoever cannot
 * ask has no step 1.
 * It leaves nothing but the strip the page keeps above its card on a phone (Steps.module.css `trailGone`). Only a trail that says so
 * (`hideWhenFormNotOffered`) goes; the decision is the Form's own (resultPhase.ts).
 */
const Steps = (props: WidgetProps<StepsWidgetData>) => {
  const formNotOffered = useAnyFormNotOffered()
  // The trail's place is not given away on a phone: the page's top strip is as high as the visitor's language choice needs, and it sits there.
  if (formNotOffered && props.widgetData.hideWhenFormNotOffered) { return <div aria-hidden className={styles.trailGone} /> }
  return <StepsTrail {...props} />
}

export default Steps
