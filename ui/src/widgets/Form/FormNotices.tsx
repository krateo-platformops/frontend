import { Alert, Collapse, Typography } from 'antd'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'

type Data = WidgetType['spec']['widgetData']

/**
 * What the form says above its fields. `notice`: an info Alert, or, with `noticeVariant: text`, a muted
 * line. `notices`, after it: one Alert each, info or (`type: warning`) warning: a title, its paragraphs,
 * and the details text (verbatim, monospace) behind a collapsed Details section.
 */
export const FormNotices = ({ notice, noticeVariant, notices }: Pick<Data, 'notice' | 'noticeVariant' | 'notices'>): React.ReactNode => {
  useTranslation()
  const hasNotice = typeof notice === 'string' && notice.trim() !== ''
  return (
    <>
      {hasNotice && noticeVariant === 'text' ? <Typography.Paragraph className={styles.noticeText} type='secondary'>{notice}</Typography.Paragraph> : null}
      {hasNotice && noticeVariant !== 'text' ? <Alert className={styles.notice} showIcon title={notice} type='info' /> : null}
      {(notices ?? []).filter(({ title }) => typeof title === 'string' && title.trim()).map(({ description, details, title, type }, index) => (
        <Alert
          className={styles.notice}
          data-form-notice={index}
          description={(description?.length || details)
            ? (
              <>
                {description?.map((paragraph, i) => <Typography.Paragraph className={styles.noticeParagraph} key={i}>{paragraph}</Typography.Paragraph>)}
                {details
                  ? <Collapse ghost items={[{ children: <pre className={styles.noticeDetails}>{details}</pre>, key: 'details', label: t('app.widgets.alert.details') }]} size='small' />
                  : null}
              </>
            )
            : undefined}
          key={index}
          showIcon
          title={title}
          type={type === 'warning' ? 'warning' : 'info'}
        />
      ))}
    </>
  )
}
