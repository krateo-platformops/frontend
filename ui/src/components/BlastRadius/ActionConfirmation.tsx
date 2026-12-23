/**
 * ActionConfirmation — the write confirmation's body when the rest action carries its own words
 * (`confirmation` on a widget's actions.rest item, actions.schema.json).
 *
 * It is NOT a second dialog. The engine has one gate for every write (confirmModalProps.ts); a
 * page that built its own Modal for "Uninstall X?" would still meet that gate after it, so the
 * person would confirm twice, the second time in field names and YAML. Instead the action hands
 * the gate its words: this body shows the message and an optional Alert, and folds the gate's own
 * facts (BlastRadiusConfirm: verb, resource, cluster, namespace, the YAML it will send) under a
 * collapsed "What will be sent" — still one click away, never gone.
 *
 * Without a radius (a read-only action that opts into requireConfirmation) there is nothing that
 * will be sent, so there is no disclosure.
 */
import { Alert, Collapse, Tag, Typography } from 'antd'

import type { BlastRadius, BlastRadiusSet } from '../../hooks/blastRadius.types'
import { t, useTranslation } from '../../i18n'
import type { RestActionConfirmation } from '../../types/Widget'
import { isExternalUrl, isInAppRoute } from '../../utils/navigation'

import styles from './ActionConfirmation.module.css'
import BlastRadiusConfirm from './BlastRadiusConfirm'

/** The disclosure's label: what the folded facts are, in the person's words. */
export const whatWillBeSent = (): string => t('app.common.action-confirmation.what-will-be-sent')

type AlertItem = NonNullable<NonNullable<RestActionConfirmation['alert']>['items']>[number]

/**
 * One object the Alert names. A link opens in a NEW tab even for a page of this app: the link is
 * inside a pending decision, and a same-tab navigation would leave the dialog standing over a
 * different page, where confirming would still run this write.
 */
const AlertItemRow = ({ item }: { item: AlertItem }) => (
  <li className={styles.item}>
    {/* An address from the data is a link only when it stays in the app or is http(s): `javascript:` and the like are drawn as the name. */}
    {item.href && (isExternalUrl(item.href) || isInAppRoute(item.href)) ? <a href={item.href} rel='noopener noreferrer' target='_blank'>{item.label}</a> : <span>{item.label}</span>}
    {item.tag ? <Tag>{item.tag}</Tag> : null}
  </li>
)

/** How many changed values the dialog lists before it counts the rest: a long list buries the Confirm. */
export const MAX_LISTED_CHANGES = 8

/** What an empty value is called in the list. */
export const noValue = (): string => t('app.common.action-confirmation.no-value')

type Change = NonNullable<RestActionConfirmation['changes']>[number]

/**
 * The values the Form filled in (`from` and `to`): one line each, old to new. An entry the Form did not
 * fill (no `to`) is not a change anyone made, so it is not listed.
 */
const ChangesList = ({ changes }: { changes: readonly Change[] }) => {
  const { t } = useTranslation()
  const listed = changes.filter((change) => change.to !== undefined)
  if (listed.length === 0) { return null }
  const shown = listed.slice(0, MAX_LISTED_CHANGES)
  const more = listed.length - shown.length

  return (
    <ul className={styles.changes} data-testid='action-confirmation-changes'>
      {shown.map((change) => (
        <li key={change.name}>
          {change.label}: <Typography.Text type='secondary'>{change.from || t('app.common.action-confirmation.no-value')}</Typography.Text> → <Typography.Text strong>{change.to || t('app.common.action-confirmation.no-value')}</Typography.Text>
        </li>
      ))}
      {more > 0 ? <li><Typography.Text type='secondary'>{t('app.common.action-confirmation.and-more', { count: more })}</Typography.Text></li> : null}
    </ul>
  )
}

export interface ActionConfirmationProps {
  confirmation: RestActionConfirmation
  radius?: BlastRadius | BlastRadiusSet
}

const ActionConfirmation = ({ confirmation, radius }: ActionConfirmationProps) => {
  const { t } = useTranslation()
  const { alert, changes, message } = confirmation
  const items = alert?.items ?? []

  return (
    <div className={styles.root} data-testid='action-confirmation'>
      {message ? <p className={styles.message}>{message}</p> : null}
      {changes ? <ChangesList changes={changes} /> : null}
      {alert ? (
        <Alert
          data-testid='action-confirmation-alert'
          description={items.length > 0 ? (
            <ul className={styles.items}>
              {items.map((item, index) => <AlertItemRow item={item} key={`${item.label}-${index}`} />)}
            </ul>
          ) : undefined}
          showIcon
          title={alert.message}
          type={alert.type}
        />
      ) : null}
      {radius ? (
        <Collapse
          ghost
          items={[{ children: <BlastRadiusConfirm detailsOpen radius={radius} />, key: 'sent', label: t('app.common.action-confirmation.what-will-be-sent') }]}
          size='small'
        />
      ) : null}
    </div>
  )
}

export default ActionConfirmation
