/**
 * The descriptions of the widget CRDs, made short enough for the chart to install. Helm keeps a release (the chart and what it
 * rendered) in ONE Secret of at most 1 MiB, and the descriptions are most of what the frontend-crds chart weighs. Only the text a
 * cluster shows (`kubectl explain`) is shortened: no field, type or enum changes, and the full text stays in the widget's
 * `*.schema.json` and in docs/widgets-api-reference.md. scripts/lint-release-size.py measures what the chart weighs.
 */

/** No description is longer than this: whole sentences as far as they fit, else the first one cut at a word. */
export const LIMIT = 150

// A sentence ends at . ! or ? (and a closing quote or bracket) followed by space and what can start the next one.
const SENTENCE_END = /(?<!\b(?:e\.g|i\.e|etc|vs|cf))[.!?]["'’”)\]]*(?=\s+[\p{Lu}\d`"'‘“([])/gu

export const shortenDescription = (text: string): string => {
  if (text.length <= LIMIT) { return text }
  const ends = [...text.matchAll(SENTENCE_END)].map((match) => match.index + match[0].length)
  ends.push(text.trimEnd().length)
  const whole = ends.filter((end) => end <= LIMIT).at(-1)
  if (whole !== undefined) { return text.slice(0, whole) }
  const head = text.slice(0, LIMIT - 1)
  const space = head.search(/\s\S*$/u)
  return `${head.slice(0, space > 0 ? space : head.length).trimEnd()}…`
}

type Schema = Record<string, unknown>
const ONE = ['items', 'additionalProperties', 'not']
const MANY = ['allOf', 'anyOf', 'oneOf']

/**
 * Shorten every description OF A SCHEMA NODE, in place. Walked as a schema: a property that is itself called `description`, and
 * a `description` key inside a default or an enum value, are data and stay as they are.
 */
export const shortenSchema = (node: unknown): void => {
  if (typeof node !== 'object' || node === null || Array.isArray(node)) { return }
  const schema = node as Schema
  if (typeof schema.description === 'string') { schema.description = shortenDescription(schema.description) }
  Object.values((schema.properties ?? {}) as Schema).forEach(shortenSchema)
  ONE.forEach((key) => shortenSchema(schema[key]))
  MANY.forEach((key) => (Array.isArray(schema[key]) ? schema[key] : []).forEach(shortenSchema))
}
