import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Button } from 'antd'
import { isValidElement, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { CopyToClipboard } from 'react-copy-to-clipboard-ts'
import remarkGfm from 'remark-gfm'

import SafeMarkdown, { SafeLink } from '../../components/SafeMarkdown/SafeMarkdown'
import TimeText from '../../components/TimeText'
import { useTranslation } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import type { WidgetProps } from '../../types/Widget'
import { timeFormOf } from '../../utils/dateFormat'
import { hasTimeTokens, timeTokensAsText } from '../../utils/timeTokens'
import { useAnyFormNotOffered } from '../Form/resultPhase'

import styles from './Markdown.module.css'
import type { Markdown as WidgetType } from './Markdown.type'
import remarkHtmlAnchors from './remarkHtmlAnchors'
import remarkTimeTokens from './remarkTimeTokens'

export type MarkdownWidgetData = WidgetType['spec']['widgetData']

// The text a fenced code block actually contains. react-markdown hands `pre` a React tree (a <code>
// element whose children are strings, sometimes split across nodes by the highlighter), so the raw
// source is not available as a prop and has to be walked out of the children.
const textFromNode = (node: ReactNode): string => {
  if (node === null || node === undefined || typeof node === 'boolean') { return '' }
  if (typeof node === 'string' || typeof node === 'number') { return String(node) }
  if (Array.isArray(node)) { return node.map(textFromNode).join('') }
  if (isValidElement(node)) { return textFromNode((node.props as { children?: ReactNode }).children) }
  return ''
}

// A fenced code block with its OWN copy button.
//
// WHY THIS EXISTS. `allowCopy` puts one button at the top of the whole widget and copies the entire
// markdown — every heading, every sentence, every code block at once. On a remediation step that
// produced something no one can use: the copied text was the prose, the JSON payload AND two shell
// commands, so it could not be pasted into a terminal, which is the only reason anyone pressed it
// (reported on /incidents/krateo-system/report-provenance-test). A command is the thing people copy,
// so the button belongs on the command.
//
// Every markdown in the portal gets this, not just remediation steps — agent prompts, the gateway
// registration steps, the seven-hop walk all carry commands and manifests in fenced blocks.
const CodeBlock = ({ children }: { children?: ReactNode }) => {
  const { t } = useTranslation()
  const [isCopied, setIsCopied] = useState(false)
  const text = useMemo(() => textFromNode(children), [children])

  return (
    <div className={styles.codeBlock}>
      <pre
        style={{
          // The one value in this block that was not a token, beside `--border-color` and
          // `--primary-color` on the next two lines. A 12% grey is theme-neutral by accident, not
          // by design: it renders the same fill on both grounds. `--lightgray-color` is the subtle
          // surface tier and moves with the mode (#F5F5F5 light, #1C1C1C dark).
          background: 'var(--lightgray-color)',
          border: '1px solid var(--border-color)',
          borderLeft: '3px solid var(--primary-color)',
          borderRadius: '4px',
          fontFamily: 'var(--font-mono)',
          fontSize: 'var(--krateo-text-body-sm)',
          overflowWrap: 'anywhere',
          // Room for the button so a long command never runs underneath it.
          paddingRight: 'calc(var(--spacing-xl) + var(--spacing-smd))',
          whiteSpace: 'pre-wrap',
        }}
      >
        {children}
      </pre>

      {/* Only when there is something to copy: an empty fence gets no button rather than a dead one. */}
      {text.trim() !== '' && (
        <CopyToClipboard
          onCopy={() => {
            setIsCopied(true)
            setTimeout(() => setIsCopied(false), 2500)
          }}
          text={text}
        >
          <Button
            aria-label={isCopied ? t('app.widgets.markdown.copied') : t('app.widgets.markdown.copy-block')}
            className={styles.codeBlockCopy}
            icon={<FontAwesomeIcon icon={['fas', isCopied ? 'check' : 'copy'] as IconProp} />}
            size='small'
            title={isCopied ? t('app.widgets.markdown.copied') : t('app.widgets.markdown.copy-block')}
          />
        </CopyToClipboard>
      )}
    </div>
  )
}

const MarkdownText = ({ uid, widgetData }: WidgetProps<MarkdownWidgetData>) => {
  const { t } = useTranslation()
  const { align, allowCopy, allowDownload, downloadFileExtension = 'txt', markdown, plain, tone } = widgetData

  const [isCopied, setIsCopied] = useState(false)

  const hasActions = useMemo(() => allowCopy || allowDownload, [allowCopy, allowDownload])

  // What a copy or a download carries: the source as written, every time token (code included) as its words.
  // A `plain` text is the string exactly as it came, for a copy and a download alike (a checksum is compared against it).
  const sourceText = !plain && hasTimeTokens(markdown) ? timeTokensAsText(markdown) : markdown

  const handleDownload = () => {
    const blob = new Blob([sourceText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const file = document.createElement('a')
    file.href = url
    file.download = `file.${downloadFileExtension}`
    file.click()
    URL.revokeObjectURL(url)
  }

  return (
    // `align`, opt-in: absent, the text keeps the alignment it inherits (no inline style at all).
    // `tone: secondary`: the secondary text colour at the small size, as a muted line under a card.
    <div className={tone === 'secondary' ? `${styles.markdown} ${styles.secondary}` : styles.markdown} style={align ? { textAlign: align } : undefined}>
      {hasActions && (
        <div className={styles.actions}>
          {allowCopy && (
            <div className={styles.button}>
              {isCopied && t('app.widgets.markdown.copied')}

              <CopyToClipboard
                onCopy={() => {
                  setIsCopied(true)
                  setTimeout(() => setIsCopied(false), 2500)
                }}
                text={sourceText}
              >
                <Button aria-label={t('app.widgets.markdown.copy')} icon={<FontAwesomeIcon icon={['fas', 'copy'] as IconProp} />} size='large' />
              </CopyToClipboard>
            </div>
          )}

          {allowDownload && (
            <div className={styles.button}>
              <Button aria-label={t('app.widgets.markdown.download')} icon={<FontAwesomeIcon icon={['fas', 'download'] as IconProp} />} onClick={handleDownload} size='large' />
            </div>
          )}
        </div>
      )}

      {/* Non-antd: react-markdown — antd has no markdown renderer (see docs/widget-authoring.md). */}
      {plain ? <div className={styles.plain}>{markdown}</div> : (
        <SafeMarkdown
          components={{
          // In-page anchor links `[text](#id)` (e.g. a summary table-of-contents, issue #69) smooth-
          // scroll to the element with that id — intercepted so react-router doesn't treat the hash as
          // a route and so we get smooth behaviour + a synced URL hash. A path of this app goes through
          // the router in the same tab; any other link opens in a new tab, rel noopener noreferrer.
            a: ({ children, href }) => {
              if (href?.startsWith('#')) {
                return (
                  <a
                    href={href}
                    onClick={(event) => {
                      const target = document.getElementById(href.slice(1))
                      if (target) {
                        event.preventDefault()
                        // `block: 'nearest'` + an explicit scroll on the actual scroll ancestor:
                        // scrollIntoView({behavior:'smooth'}) is a no-op inside this app's
                        // `ant-layout-content` scroller (a re-render cancels the animation before it
                        // starts), so we jump instantly, which is the expected behaviour for a ToC.
                        target.scrollIntoView({ behavior: 'auto', block: 'start' })
                        window.history.replaceState(null, '', href)
                      }
                    }}
                  >
                    {children}
                  </a>
                )
              }
              // Every other link: a page of this app through the router, anything else in a new tab (SafeLink).
              return <SafeLink href={href}>{children}</SafeLink>
            },
            // Fenced code blocks WRAP instead of scrolling horizontally: in the narrow content
            // column (and the docked Agentiko rail) a JSON payload or a shell command on one long
            // line would hide behind a horizontal scrollbar. `pre-wrap` keeps the authored newlines
            // + indentation but soft-wraps long lines; `overflowWrap: anywhere` breaks a single
            // unbreakable token (a long ref/URL) so nothing ever needs a scrollbar to be read.
            // CodeBlock adds the per-block copy button — see its own note.
            pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
            // A time token (remarkTimeTokens): the words in the viewer's zone, full date on hover and focus.
            time: (props) => {
              const { dateTime } = props as { dateTime?: string }
              const form = timeFormOf((props as { 'data-form'?: string })['data-form'])
              return form ? <TimeText form={form} value={dateTime} /> : <time dateTime={dateTime}>{dateTime}</time>
            },
          }}
          key={uid}
          // GitHub-flavoured markdown: pipe tables, ~~strikethrough~~, task lists, bare URLs as links.
          // Without it a `| a | b |` table — what every generated report is made of — rendered as one
          // paragraph of pipes. Then `<a href>` anchors become links (remarkHtmlAnchors: links only,
          // no other HTML). Order matters: GFM must have split the table into cells first. Time tokens last,
          // on the text the others leave (remarkTimeTokens).
          remarkPlugins={[remarkGfm, remarkHtmlAnchors, remarkTimeTokens]}
        >
          {markdown}
        </SafeMarkdown>
      )}
    </div>
  )
}

/** A line that belongs to a Form on the page (`hideWhenFormNotOffered`) goes while the form is not offered; the decision is the Form's own (resultPhase.ts). */
const Markdown = (props: WidgetProps<MarkdownWidgetData>) => {
  const formNotOffered = useAnyFormNotOffered()
  return formNotOffered && props.widgetData.hideWhenFormNotOffered ? null : <MarkdownText {...props} />
}

export default Markdown
