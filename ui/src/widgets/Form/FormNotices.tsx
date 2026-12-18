import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Alert, Button, Collapse, Typography } from 'antd'
import { useState } from 'react'
import { CopyToClipboard } from 'react-copy-to-clipboard-ts'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'

type Data = WidgetType['spec']['widgetData']

/** A command or snippet a notice asks the person to run, verbatim in monospace, with the way to copy it. */
const CodeBlock = ({ code }: { code: string }): React.ReactNode => {
  useTranslation()
  const [copied, setCopied] = useState(false)
  const label = t(copied ? 'app.widgets.markdown.copied' : 'app.widgets.markdown.copy-block')
  return (
    <div className={styles.noticeCode} data-form-notice-code>
      <pre className={styles.noticeCodeText}>{code}</pre>
      <CopyToClipboard onCopy={() => { setCopied(true) }} text={code}>
        <Button aria-label={label} icon={<FontAwesomeIcon icon={['fas', copied ? 'check' : 'copy'] as IconProp} />} size='small' title={label} />
      </CopyToClipboard>
    </div>
  )
}

/** Steps a notice lists, each marked done or still to do; the mark is drawn AND said, so it is not colour alone. */
const Checklist = ({ items }: { items: ReadonlyArray<{ done?: boolean | undefined; text: string }> }): React.ReactNode => {
  useTranslation()
  return (
    <ul className={styles.noticeChecklist} data-form-notice-checklist>
      {items.map(({ done, text }, index) => (
        <li key={index}>
          <FontAwesomeIcon aria-hidden='true' icon={[done ? 'fas' : 'far', done ? 'circle-check' : 'circle'] as IconProp} />
          <span className={styles.srOnly}>{t(done ? 'app.widgets.form.notice-step-done' : 'app.widgets.form.notice-step-todo')}</span>
          {text}
        </li>
      ))}
    </ul>
  )
}

/**
 * What the form says above its fields. `notice`: an info Alert, or, with `noticeVariant: text`, a muted
 * line. `notices`, after it: one Alert each, info or (`type: warning`) warning: a title, its paragraphs,
 * a checklist of steps, a code block with a Copy button (`code`, verbatim) and the details text (verbatim,
 * monospace) behind a collapsed Details section.
 */
export const FormNotices = ({ notice, noticeVariant, notices }: Pick<Data, 'notice' | 'noticeVariant' | 'notices'>): React.ReactNode => {
  useTranslation()
  const hasNotice = typeof notice === 'string' && notice.trim() !== ''
  return (
    <>
      {hasNotice && noticeVariant === 'text' ? <Typography.Paragraph className={styles.noticeText} type='secondary'>{notice}</Typography.Paragraph> : null}
      {hasNotice && noticeVariant !== 'text' ? <Alert className={styles.notice} showIcon title={notice} type='info' /> : null}
      {(notices ?? []).filter(({ title }) => typeof title === 'string' && title.trim()).map(({ checklist, code, description, details, paragraphs, title, type }, index) => (
        <Alert
          className={styles.notice}
          data-form-notice={index}
          description={(description?.length || paragraphs?.length || details || code || checklist?.length)
            ? (
              <>
                {description?.map((paragraph, i) => <Typography.Paragraph className={styles.noticeParagraph} key={i}>{paragraph}</Typography.Paragraph>)}
                {paragraphs?.map(({ text }, i) => <Typography.Paragraph className={styles.noticeParagraph} key={`p${i}`}>{text}</Typography.Paragraph>)}
                {checklist?.length ? <Checklist items={checklist} /> : null}
                {code ? <CodeBlock code={code} /> : null}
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

/** `footerNotice`: a muted line under the action bar, outside the pinned strip, so it stays with the buttons it explains. */
export const FooterNotice = ({ text }: { text: string | undefined }): React.ReactNode =>
  (typeof text === 'string' && text.trim() !== '' ? <Typography.Paragraph className={styles.footerNotice} data-form-footer-notice type='secondary'>{text}</Typography.Paragraph> : null)
