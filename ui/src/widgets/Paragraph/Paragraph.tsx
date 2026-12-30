import { Typography } from 'antd'
import Linkify from 'linkify-react'

import { textWithLinks } from '../../components/AppLink/textWithLinks'
import { useOwnState } from '../../components/ChildReport'
import DetailsList from '../../components/DetailsList/DetailsList'
import type { WidgetProps } from '../../types/Widget'
import { resolveLocalTokens } from '../../utils/localTokens'

import styles from './Paragraph.module.css'
import type { Paragraph as WidgetType } from './Paragraph.type'

export type ParagraphWidgetData = WidgetType['spec']['widgetData']

/**
 * A URL is linked only when it is written with its scheme (`https://…`). linkify's default also links
 * a bare domain, and in this portal's text a bare "domain" is almost always something else: a file
 * name (`gen_composition.py`, .py being a country domain), an API group (`acmefeedback.example.io`),
 * an object path (`composition.krateo.io/Installer/krateo-system/installer`). Each became a link to
 * an unrelated outside site. An e-mail address is still linked: it cannot be mistaken for one.
 */
const hasScheme = (value: string): boolean => /^[a-z][a-z\d+.-]*:\/\//i.test(value)

const Paragraph = ({ uid, widgetData }: WidgetProps<ParagraphWidgetData>) => {
  const { code, copyable, delete: del, detailsItems, detailsLabel, disabled, ellipsis, hideWhenEmpty, italic, level, mark, size, strong, text, textLinks, type, underline, variant } = widgetData

  // `hideWhenEmpty`: no text (and no details) -> the paragraph is not there, no empty line and no gap; a container that asks is told.
  const nothing = !!hideWhenEmpty && !String(text ?? '').trim() && !detailsItems?.length
  useOwnState(nothing ? 'empty' : undefined)
  if (nothing) { return null }

  // Resolve client-side tokens ({localTimeOfDay}, {displayName}, and time tokens such as {ago:<ISO>}) in the
  // browser so they reflect the viewer's clock and zone regardless of snowplow's cached server `now`. See
  // utils/localTokens and components/TimeText/withTimeTokens. A `{<token>}` that `textLinks` names becomes
  // that link, in the sentence ("48 of 120 shown · {all}"): components/AppLink/textWithLinks.
  const resolvedText = textWithLinks(resolveLocalTokens(text), textLinks)

  const content = (
    <Linkify
      options={{
        rel: 'noopener noreferrer',
        target: '_blank',
        validate: { url: hasScheme },
      }}
    >
      {resolvedText}
    </Linkify>
  )

  // `variant: eyebrow` is the small uppercase mono section caption: the label in front of a chip
  // group, or the line above a table. Page-header eyebrows no longer exist (the shell breadcrumb
  // carries that line), so every eyebrow left is a body caption and renders.
  // `size: small` is the smaller line on any Paragraph; a secondary one is small already, by its type.
  // `ellipsis` keeps the text to one line: the paragraph's `pre-line` (which keeps the text's own line breaks) would otherwise win over
  // antd's `nowrap`, and the text ran on over several lines (frontend#1536).
  const className = [styles.paragraph, variant === 'eyebrow' ? styles.eyebrow : '', size === 'small' ? styles.small : '', ellipsis ? styles.ellipsis : ''].filter(Boolean).join(' ')

  // A `level` promotes the text to a Typography.Title (h1-h5); otherwise it
  // renders as a body Paragraph. Both share the same inline-style props.
  const disclosure = detailsItems?.length ? <DetailsList items={detailsItems} label={detailsLabel} /> : null

  if (level) {
    const title = (
      <Typography.Title
        className={className}
        code={code}
        copyable={copyable}
        delete={del}
        disabled={disabled}
        ellipsis={ellipsis}
        italic={italic}
        key={uid}
        level={level}
        mark={mark}
        type={type}
        underline={underline}
      >
        {content}
      </Typography.Title>
    )
    return disclosure ? <div key={uid}>{title}{disclosure}</div> : title
  }

  const paragraph = (
    <Typography.Paragraph
      className={className}
      code={code}
      copyable={copyable}
      delete={del}
      disabled={disabled}
      ellipsis={ellipsis}
      italic={italic}
      key={uid}
      mark={mark}
      strong={strong}
      type={type}
      underline={underline}
    >
      {content}
    </Typography.Paragraph>
  )
  return disclosure ? <div key={uid}>{paragraph}{disclosure}</div> : paragraph
}

export default Paragraph
