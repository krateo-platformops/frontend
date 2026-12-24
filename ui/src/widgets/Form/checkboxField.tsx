import { Form as AntdForm, Checkbox, type CheckboxProps, theme } from 'antd'
import type { Rule } from 'antd/es/form'
import type { JSONSchema4 } from 'json-schema'

import { getLocale, t } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import { CHECKBOX_KEY } from './fieldKeys'
import { fieldHelpOf, type Marks, requiredMarkFor } from './fieldPresentation'
import styles from './Form.module.css'
import { fieldLabel, startedBy } from './schemaRules'
import { SourceText } from './SourceText'

/**
 * A boolean field drawn as a Checkbox whose text is the field's label — a `checkboxes` entry of
 * widgetData, written on the field's node by fieldConfig.ts:
 *
 * ```yaml
 * checkboxes:
 *   - name: consent
 *     link: { text: privacy policy, href: https://example.com/privacy }
 *     requiredMessage: Please agree to the processing of your details.
 *   - name: newsletter
 *     hideOptionalMark: true       # no "(optional)" after it under `requiredMark: optional`
 * ```
 *
 * The label is plain text, never markup. One phrase of it can be a link: the first occurrence of
 * `link.text` becomes an anchor to `link.href` (or the link follows the label, when the phrase is
 * not in it). Only an http(s), mailto or same-origin path href is drawn as a link; any other is
 * dropped and its phrase stays text.
 */
export interface CheckboxSpec {
  link?: { text: string; href: string }
  /** shown when a REQUIRED checkbox is left unticked */
  requiredMessage?: string
  /**
   * No "(optional)" after an OPTIONAL checkbox under `requiredMark: optional` — for a box whose own
   * sentence already says it is a choice ("Send me occasional news…"). A required box is unaffected.
   */
  hideOptionalMark?: boolean
  /**
   * Set by fieldConfig.ts from the entry a `fromPick` chose: a SHORT text is the label itself; a LONG one stands open above the box
   * (SourceText.tsx) and the label is a neutral sentence. `language` is the text's own, `usedFallback` says the viewer's has none.
   */
  source?: { language: string; long: boolean; text: string; usedFallback: boolean }
}

export const getCheckboxSpec = (node: JSONSchema4): CheckboxSpec | undefined => {
  const raw: unknown = node[CHECKBOX_KEY]
  if (node.type !== 'boolean' || !raw || typeof raw !== 'object' || Array.isArray(raw)) { return undefined }
  return raw
}

const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/** Whitespace or a control character. The URL parser silently drops some (tab, newline), so the
 * href it navigates to is not the one that was checked. */
const UNSAFE_CHAR = /[\s\p{Cc}]/u

/**
 * The href a label may link to, as the browser will navigate to it; undefined for anything else
 * (`javascript:`, `data:`, an off-site `//host`, …). A path is resolved against the portal and kept
 * only if it stays on it.
 */
export const safeHref = (href: string): string | undefined => {
  const trimmed = href.trim()
  if (!trimmed || UNSAFE_CHAR.test(trimmed)) { return undefined }
  try {
    if (trimmed.startsWith('/')) {
      const url = new URL(trimmed, window.location.origin)
      return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : undefined
    }
    const url = new URL(trimmed)
    return LINK_PROTOCOLS.has(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

/** The checkbox's text: the label, with the spec's link phrase as an anchor. */
export const CheckboxText = ({ label, labelLang, link }: { label: string; labelLang?: string; link?: CheckboxSpec['link'] }): React.ReactNode => {
  const href = link ? safeHref(link.href) : undefined
  // The label's own language, when it is a text from a source: a screen reader says it in that language.
  const said = (text: string): React.ReactNode => (labelLang ? <span lang={labelLang}>{text}</span> : text)
  if (!link || !href) { return said(label) }
  const anchor = (
    <a
      href={href}
      // the form stays where it is: a consent text's link is read beside the form, not instead of it
      rel='noopener noreferrer'
      target='_blank'
    >
      {link.text}
    </a>
  )
  const at = label.indexOf(link.text)
  if (at < 0) { return <>{said(label)} {anchor}</> }
  return <>{said(label.slice(0, at))}{anchor}{said(label.slice(at + link.text.length))}</>
}

const DEFAULT_REQUIRED_MESSAGE = 'Tick this box to continue.'

/**
 * A required checkbox must be TICKED. `required: true` alone accepts `false` (it is a value), which
 * is right for a Switch and wrong for a box someone has to agree to. In an optional object (`group`)
 * it is owed only once the object holds something, as every required field there.
 */
export const mustBeTicked = (spec: CheckboxSpec, group: Array<string | number> | undefined, defaults?: unknown): Rule => ({ getFieldValue }) => ({
  validator: (_rule, value: unknown) => (value === true || (group && !startedBy(getFieldValue(group), defaults))
    ? Promise.resolve()
    : Promise.reject(new Error(spec.requiredMessage ?? DEFAULT_REQUIRED_MESSAGE))),
})

/** The name of a language in the viewer's own language ("inglese" on the Italian page), or the tag itself when the runtime does not know it. */
const languageName = (tag: string): string => {
  try {
    return new Intl.DisplayNames([getLocale()], { type: 'language' }).of(tag.split('-')[0]) ?? tag
  } catch {
    return tag
  }
}

/**
 * A checkbox whose description starts with the text it confirms. Form.Item replaces a child's own `aria-describedby` with the id of its
 * extra line, so the id of the text region is put in front of what Form.Item passes, and the text is read first.
 */
/**
 * Hands the box of a changed text the very fill and frame an Alert of type warning has in the theme in force: antd derives them from its
 * seed (differently in light and in dark), so a colour of ours would match in one theme and not in the other.
 */
const WarningSurfaces = ({ children }: { children: React.ReactNode }) => {
  const { token } = theme.useToken()
  return <div style={{ '--source-warning-bg': token.colorWarningBg, '--source-warning-border': token.colorWarningBorder } as React.CSSProperties}>{children}</div>
}

const DescribedCheckbox = ({ readFirst, ...props }: CheckboxProps & { readFirst?: string }) => {
  const by = [readFirst, props['aria-describedby']].filter(Boolean).join(' ')
  return <Checkbox {...props} aria-describedby={by || undefined} />
}

/**
 * A boolean with a `checkboxes` entry: an antd Checkbox whose text is the field's label (with its
 * one link), and, when required, it must be ticked. The label is the checkbox's own, so the
 * Form.Item has none; the description goes under the box.
 */
export const checkboxItem = (key: string, node: JSONSchema4, path: Array<string | number>, isRequired: boolean, group: FieldPath | undefined, marks: Marks, groupDefaults?: unknown): React.ReactNode => {
  const spec = getCheckboxSpec(node) ?? {}
  const { source } = spec
  const description = typeof node.description === 'string' ? node.description : ''
  const help = fieldHelpOf(node)
  let extra: React.ReactNode = description ? <span className={styles.fieldDesc}>{description}</span> : undefined
  // `fieldHelp` follows the description, both under the box.
  if (help) { extra = extra ? <>{extra} {help}</> : help }
  // A text that is not in the viewer's language says so, small, under the box (the text carries its own `lang`).
  if (source?.usedFallback) {
    const note = <span className={styles.fieldDesc}>{t('app.widgets.form.text-only-in-language', { language: languageName(source.language) })}</span>
    extra = extra ? <>{extra} {note}</> : note
  }
  // A text from a source: the link to the notice stands on its OWN line under the text, level with it, not inside the sentence.
  const linkHref = source && spec.link ? safeHref(spec.link.href) : undefined
  if (source && spec.link && linkHref) {
    const line = <span className={styles.checkboxLinkLine}><a href={linkHref} rel='noopener noreferrer' target='_blank'>{spec.link.text}</a></span>
    extra = extra ? <>{line}{extra}</> : line
  }
  const textId = `source-text-${path.join('-')}`
  const item = (
    <AntdForm.Item
      className={source ? `${styles.field} ${styles.sourceCheckbox}` : styles.field}
      colon={false}
      extra={extra}
      key={path.join('.')}
      labelCol={{ span: 24 }}
      name={path}
      rules={isRequired ? [mustBeTicked(spec, group, groupDefaults)] : undefined}
      valuePropName='checked'
      wrapperCol={{ span: 24 }}
    >
      <DescribedCheckbox className={styles.checkbox} readFirst={source?.long ? textId : undefined}>
        <CheckboxText label={source?.long ? t('app.widgets.form.text-confirm') : fieldLabel(key, node)} labelLang={source && !source.long ? source.language : undefined} link={source ? undefined : spec.link} />
        {spec.hideOptionalMark && !isRequired ? null : requiredMarkFor(isRequired, marks)}
      </DescribedCheckbox>
    </AntdForm.Item>
  )
  if (!source) { return item }
  return (
    <WarningSurfaces key={path.join('.')}>
      {source.long ? <SourceText id={textId} language={source.language} text={source.text} /> : null}
      {item}
    </WarningSurfaces>
  )
}
