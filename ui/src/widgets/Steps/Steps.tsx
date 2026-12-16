import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Steps as AntdSteps } from 'antd'
import { Link } from 'react-router'

import TimeText from '../../components/TimeText/TimeText'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import WidgetRenderer from '../../components/WidgetRenderer'
import { t } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { getEndpointUrl } from '../../utils/utils'
import { useAnyFormResult } from '../Form/resultPhase'
import { useAnyFormReviewing } from '../Form/reviewPhase'

import styles from './Steps.module.css'
import type { Steps as WidgetType } from './Steps.type'

export type StepsWidgetData = WidgetType['spec']['widgetData']

type StepStatus = NonNullable<StepsWidgetData['items'][number]['status']>

const Steps = ({ resourcesRefs, uid, widgetData }: WidgetProps<StepsWidgetData>) => {
  const { current, items = [], orientation, resultCurrent, reviewCurrent, size, status, titlePlacement, type, variant } = widgetData
  // A wizard whose last step is a Form's Review: while that review shows, the header says so.
  const formReviewing = useAnyFormReviewing()
  // A wizard whose Form ended in a Result ("Check your inbox"): the header says which step that is. The Result wins over the Review.
  const formResult = useAnyFormResult()
  const followed = [formResult ? resultCurrent : undefined, formReviewing ? reviewCurrent : undefined].find((step) => step !== undefined)
  const active = followed ?? current ?? 0

  // What goes under a step's title: its description, its link (a finished wizard step's way back,
  // "Change blueprint"), and an inline widget. The step itself stays unclickable, so only the
  // words that say what happens navigate.
  const body = (
    { description, link, resourceRefId, time }: StepsWidgetData['items'][number],
    index: number,
  ) => {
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

  if (variant === 'bars') {
    // The same rule antd follows: before `current` is done, `current` is the step in progress
    // (or the widget's `status`), after it is still to come; an item's own `status` wins.
    const stateOf = (index: number, own?: StepStatus): StepStatus => {
      if (own) { return own }
      if (index < active) { return 'finish' }
      if (index === active) { return status ?? 'process' }
      return 'wait'
    }
    return (
      <ol aria-label={t('app.widgets.steps.aria-label')} className={styles.bars} key={uid}>
        {items.map((item, index) => {
          const state = stateOf(index, item.status)
          return (
            <li
              aria-current={state === 'process' ? 'step' : undefined}
              className={`${styles.bar} ${styles[`bar-${state}`]}`}
              data-status={state}
              key={`${uid}-bar-${index}`}
            >
              <span className={styles.barEyebrow}>
                {item.eyebrow ?? t('app.widgets.steps.step-n', { n: index + 1 })}
                {state === 'finish' && <span aria-label={t('app.widgets.steps.done')}> ✓</span>}
              </span>
              <span className={styles.barTitle}>
                {withTimeTokens(item.title)}
                {item.subTitle && <span className={styles.barSubTitle}>{item.subTitle}</span>}
              </span>
              {(item.description || item.time || item.link || item.resourceRefId) && (
                <span className={styles.barDescription}>{body(item, index)}</span>
              )}
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <AntdSteps
      className={styles.steps}
      current={active}
      items={items.map((item, index) => {
        const { eyebrow, icon, status: itemStatus, subTitle, title } = item
        return {
          description: body(item, index),
          icon: icon ? <FontAwesomeIcon icon={icon as IconProp} /> : undefined,
          status: itemStatus,
          subTitle,
          // A per-item "eyebrow" (e.g. "Step 1") renders mono/uppercase ABOVE the title — antd
          // Steps has no above-title slot, so compose the title node ourselves when set.
          title: eyebrow
            ? (
              <span className={styles.titleStack}>
                <span className={styles.eyebrow}>{eyebrow}</span>
                <span>{withTimeTokens(title)}</span>
              </span>
            )
            : withTimeTokens(title),
        }
      })}
      key={uid}
      orientation={orientation}
      size={size}
      status={status}
      titlePlacement={titlePlacement}
      type={type}
    />
  )
}

export default Steps
