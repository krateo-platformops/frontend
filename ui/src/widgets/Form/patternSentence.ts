import type { JSONSchema4 } from 'json-schema'

import { type AppMessageKey, t } from '../../i18n'

/**
 * The common shapes a `pattern` takes, recognised by what each accepts and refuses rather than by how it
 * is spelled (`[-a-z0-9]` and `[a-z0-9-]` are one class): the sentence then says what to type, with an
 * example, so nobody has to read a regular expression.
 */
const PATTERN_SHAPES: ReadonlyArray<{ accepts: string[]; key: AppMessageKey; refuses: string[] }> = [
  // A Kubernetes DNS-1123 label: a namespace, most names.
  { accepts: ['a', '1', 'my-app', 'a1-b2'], key: 'app.widgets.form.pattern.dns-label', refuses: ['-a', 'a-', 'A', 'a.b', 'a_b', 'a b'] },
  // A DNS-1123 subdomain: a resource name that may hold dots.
  // The same name that must also START with a letter (an RFC 1035 label: a Service name, many identifiers).
  { accepts: ['a', 'my-app', 'a1-b2'], key: 'app.widgets.form.pattern.letter-first', refuses: ['1', '-a', 'a-', 'A', 'a.b', 'a_b', 'a b'] },
  { accepts: ['a', 'my-app', 'my-app.example.com'], key: 'app.widgets.form.pattern.dns-subdomain', refuses: ['-a', 'a-', 'A', '.a', 'a.', 'a..b', 'a_b'] },
  { accepts: ['a', 'my-app', '-a', 'a-', '1'], key: 'app.widgets.form.pattern.lower-dashes', refuses: ['A', 'a.b', 'a_b', 'a b'] },
  { accepts: ['0', '8080'], key: 'app.widgets.form.pattern.digits', refuses: ['a', '1a', '-1', '1.5', ' 1'] },
]

/** The first sentence of a text, or nothing when there is none. */
export const firstSentence = (text: unknown): string => {
  if (typeof text !== 'string') { return '' }
  const [first = ''] = text.trim().split(/(?<=[.!?])\s+/)
  return first.trim()
}

/**
 * What a value that does not match `pattern` is told: what to type, in words, and never the expression
 * itself, in the field or in a tooltip. A shape it does not recognise says so plainly, followed by at most
 * the first sentence of the field's own description when it has one.
 */
export const patternSentence = (pattern: RegExp, node: Pick<JSONSchema4, 'description'> = {}): string => {
  const shape = PATTERN_SHAPES.find(({ accepts, refuses }) => accepts.every((sample) => pattern.test(sample)) && !refuses.some((sample) => pattern.test(sample)))
  if (shape) { return t(shape.key) }
  const hint = firstSentence(node.description)
  return hint ? t('app.widgets.form.pattern.other-hint', { hint }) : t('app.widgets.form.pattern.other')
}
