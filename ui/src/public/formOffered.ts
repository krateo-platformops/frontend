/**
 * Whether the form of a public page is offered, asked before anybody opens the page: the login page shows a link to it only then
 * (publicServing.ts).
 *
 * A form can stand down in the browser: a checkbox's `withoutLinkResult` takes its place when that checkbox has no link to its notice, and the
 * notice's address may come from the service the form reads (`publicSource`). So neither the installation's settings nor the page's root know it.
 * This reads what the page itself reads, the same way (no credential, the same allowlist), and decides with the function the form decides with
 * (`resultWithoutLink`): the link and the form follow one condition and cannot disagree.
 *
 * Only a clear answer says "not offered". A part that cannot be read, a source that gives nothing, a page with no such form: `true`, as it was.
 */
import { createAllowlistedGet } from '../transport/allowlistedPost'
import { type PickSpec, type PickState, resolvePick } from '../utils/sourcePick'
import { resultWithoutLink } from '../widgets/Form/withoutLinkResult'

import { anonymousFetch } from './anonymousTransport'

type Raw = Record<string, unknown>

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value)

/** The kinds a page puts a form in; any other child of the page (a trail, a line of text) is not read. */
const CONTAINERS = new Set(['cards', 'flexes'])
/** The page's root, its cards, what stands in them: deeper than this no form is looked for. */
const MAX_LEVELS = 3

const resourceOf = (path: string): string | null => new URLSearchParams(path.slice(path.indexOf('?') + 1)).get('resource')

/** The `/call` paths a widget's answer refers to, those it may read. */
const childPaths = (widget: unknown): string[] => {
  const status = isRecord(widget) && isRecord(widget.status) ? widget.status : undefined
  const items = isRecord(status?.resourcesRefs) ? status.resourcesRefs.items : undefined
  return Array.isArray(items)
    ? items.flatMap((item) => (isRecord(item) && item.allowed !== false && (item.verb ?? 'GET') === 'GET' && typeof item.path === 'string' ? [item.path] : []))
    : []
}

const isPickSpec = (spec: unknown): spec is PickSpec => isRecord(spec) && [spec.name, spec.block, spec.from].every((each) => typeof each === 'string')

export interface FormOfferedOptions {
  /** The parsed `PUBLIC_POST_PATHS`: a form's source is read only from under it, as the form does. */
  allowlist: readonly string[]
  locale: string
  /** The page root's answer, already read. */
  root: unknown
  signal: AbortSignal
  snowplowBase: string
}

export const isFormOffered = async ({ allowlist, locale, root, signal, snowplowBase }: FormOfferedOptions): Promise<boolean> => {
  const read = async (path: string): Promise<unknown> => {
    try {
      const response = await anonymousFetch(`${snowplowBase}${path}`, { signal })
      return response.ok ? await response.json() as unknown : undefined
    } catch {
      return undefined
    }
  }
  const readSource = async (path: string): Promise<Raw | undefined> => {
    try {
      const response = await createAllowlistedGet(allowlist)(path, { signal })
      const body: unknown = response.ok ? await response.json() : undefined
      return isRecord(body) ? body : undefined
    } catch {
      return undefined
    }
  }

  const standsDown = async (form: unknown): Promise<boolean> => {
    const data = isRecord(form) && isRecord(form.status) && isRecord(form.status.widgetData) ? form.status.widgetData : undefined
    const boxes = data?.checkboxes
    if (!data || !Array.isArray(boxes) || !boxes.some((box) => isRecord(box) && isRecord(box.withoutLinkResult))) { return false }
    const specs = Array.isArray(data.sourcePicks) ? data.sourcePicks.filter(isPickSpec) : []
    const path = isRecord(data.publicSource) ? data.publicSource.path : undefined
    // As the form (useSourcePicks): with picks to make, a source that gave nothing decides nothing.
    const source = specs.length && typeof path === 'string' ? await readSource(path) : undefined
    if (specs.length && !source) { return false }
    const picks: Record<string, PickState> = Object.fromEntries(specs.map((spec) => [spec.name, resolvePick(spec, source, locale)]))
    return resultWithoutLink(boxes, picks, true) !== undefined
  }

  let level: unknown[] = [root]
  const seen = new Set<string>()
  for (let depth = 0; depth < MAX_LEVELS && level.length; depth += 1) {
    const paths = level.flatMap(childPaths).filter((path) => !seen.has(path) && !!seen.add(path))
    const forms = paths.filter((path) => resourceOf(path) === 'forms')
    const containers = paths.filter((path) => CONTAINERS.has(resourceOf(path) ?? ''))
    // One level after the other: a level's addresses are in the answers of the one before.
    // eslint-disable-next-line no-await-in-loop -- as above
    const [downs, next] = await Promise.all([Promise.all(forms.map(async (path) => standsDown(await read(path)))), Promise.all(containers.map(read))])
    if (downs.some(Boolean)) { return false }
    level = next
  }
  return true
}
