/* eslint-disable no-console */
/**
 * Derive the builder's knowledge of widget kinds FROM THE CRDs, at build time.
 *
 * WHAT THIS REPLACES. Four separate hand-maintained facts, each of which had already drifted:
 *
 *   1. `LAYOUT_KINDS` — a five-entry literal of "things that hold children". The CRDs describe
 *      eleven, so the builder could not create a ButtonGroup, Filters, Form, Menu, PageHeader or
 *      Steps, and treated PageHeader as a LEAF in every draft it seeds.
 *   2. The set of kinds the palette can place — seven, hardcoded in the `page-composable`
 *      RESTAction in a DIFFERENT repository, against forty-four that exist.
 *   3. `newContainerYaml`'s skeleton — one hand-written shape that happens to satisfy Flex, Row,
 *      Col, Card and Tabs. Thirty-seven of the forty-four kinds have REQUIRED widgetData fields
 *      (BarChart wants data/xField/yField; Button wants actions/clickActionId), so one skeleton
 *      cannot serve them and a missing required field is rejected at apply — at publish, long
 *      after the gesture that caused it.
 *   4. Which kinds can be data-bound. All of them can: every widget CRD carries `spec.apiRef`.
 *
 * WHY BUILD TIME AND NOT DISCOVERY. The obvious move is to ask the cluster, and it is wrong here:
 * these CRDs ship FROM THIS REPOSITORY (`helm/frontend-crds`) and are pinned in lockstep with the
 * image that renders them — the installer carries `frontend` and `frontend-crd` at one version. A
 * runtime call would have the frontend ask a remote service to tell it something it compiled from
 * its own source tree, and would need a snowplow endpoint that does not exist: `/api-info/names` is
 * a per-KIND lookup and there is no group enumeration. Reading them here also preserves the
 * property `dropTargets` states — "no discovery, nothing to go stale".
 *
 * WHAT STILL NEEDS THE CLUSTER: which INSTANCES exist. That is data, it is per-user, and it stays a
 * runtime `/call` under the caller's own RBAC.
 *
 * DRIFT IS A CI EVENT. The generated module is committed, and `--check` re-derives and diffs. A
 * required field added to a CRD next quarter fails a pull request instead of a publish.
 */
import fs from 'node:fs/promises'
import { basename, join } from 'node:path'

import { glob } from 'glob'
import yaml from 'js-yaml'

import { ALLOWED_RESOURCES_DESCRIPTION } from './containment'
import { shortenDescription } from './shorten-descriptions'

const CRD_GLOB = join(process.cwd(), '..', 'helm', 'frontend-crds', 'templates', '*.crd.yaml')
/** The widgets' own schema files: the CRDs carry their descriptions cut short, to keep the chart small. */
const SCHEMA_GLOB = join(process.cwd(), 'src', 'widgets', '**', '*.schema.json')
const OUTPUT = join(process.cwd(), 'src', 'pages', 'PageBuilder', 'widgetKinds.generated.ts')
/** The named slots alone. The object tree is part of the program every page starts with, and the schemas are not for it. */
const SLOTS_OUTPUT = join(process.cwd(), 'src', 'pages', 'PageBuilder', 'widgetSlots.generated.ts')

interface Schema {
  enum?: string[]
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  type?: string
  default?: unknown
  description?: string
}

interface CrdDoc {
  spec?: {
    names?: { kind?: string; plural?: string }
    versions?: { schema?: { openAPIV3Schema?: Schema } }[]
  }
}

/**
 * Does this kind hold ORDERED CHILD REFERENCES — the shape `placeChild` actually writes?
 *
 * `allowedResources` alone is not the test, and using it would be actively harmful: Table,
 * Breadcrumb and Descriptions declare the field while holding no child references at all, so they
 * would light up as drop targets, accept a drop, gain a resourcesRefs entry, and render nothing.
 * That is the failure `structureEdit` calls the worst available — the page publishes clean and
 * comes up with a hole in it.
 *
 * The real test is an ordered `widgetData.items[]` whose entries carry `resourceRefId`.
 */
const holdsChildren = (widgetData: Schema | undefined): boolean => {
  const items = widgetData?.properties?.items
  const entry = items?.items
  return !!entry?.properties && 'resourceRefId' in entry.properties
}

/**
 * NAMED SLOTS — the third containment shape, and the one the builder had no vocabulary for.
 *
 * A container holds an ordered `items[]`. A Card ALSO has `cover` and `extraRefId`, and a Layout
 * holds its children entirely through `content`, `header` and `footer`: single properties each
 * carrying one `resourceRefId`. So a Card with a cover has a child the object tree never showed and
 * the canvas never drew — the projection omitted part of the thing it claims to project.
 *
 * DETECTED, NOT LISTED, for the same reason nothing else here is listed: a hand-written list of
 * five property names is the class of literal this generator exists to remove. The marker is
 * structural-ish rather than structural — `type: string` plus a description naming `resourceRefId`
 * — because the CRDs carry no dedicated field for it. That is weaker than the `items[]` test and
 * it fails SAFE: a reworded description stops a slot being offered, which loses a capability rather
 * than corrupting a page. Exactly five properties across all forty-four CRDs match today, and the
 * test pins them so a rewording is a failing PR rather than a silent loss.
 */
const namedSlots = (widgetData: Schema | undefined): string[] =>
  Object.entries(widgetData?.properties ?? {})
    .filter(([, property]) => property.type === 'string' && (property.description ?? '').includes('resourceRefId'))
    .map(([name]) => name)
    .sort()

const widgetDataOf = (doc: CrdDoc): Schema | undefined => {
  const versions = doc.spec?.versions ?? []
  const root = versions[versions.length - 1]?.schema?.openAPIV3Schema
  return root?.properties?.spec?.properties?.widgetData
}

/**
 * Put back, on the CRD's own tree, each description the CRD chart carries cut short: the builder reads
 * them as field help and to find the named slots. A node is restored only where the schema file's text
 * at the same place shortens to what the CRD says, so nothing else is taken from the schema file.
 */
const withFullDescriptions = (node: unknown, source: unknown): unknown => {
  if (Array.isArray(node)) {
    const from: unknown[] = Array.isArray(source) ? source : []
    return node.map((entry, index) => withFullDescriptions(entry, from[index]))
  }
  if (!node || typeof node !== 'object') {
    return node
  }
  const from = (source && typeof source === 'object' ? source : {}) as Record<string, unknown>
  return Object.fromEntries(Object.entries(node).map(([key, value]) => {
    const full = from[key]
    if (key === 'description' && typeof value === 'string' && typeof full === 'string') {
      return [key, shortenDescription(full) === value ? full : value]
    }
    return [key, withFullDescriptions(value, full)]
  }))
}

/** The widgetData schema of every schema file, by the kind it declares. */
const sourceSchemas = async (): Promise<Map<string, unknown>> => {
  const files = await glob(SCHEMA_GLOB)
  const schemas = await Promise.all(files.map(async (file) => JSON.parse(await fs.readFile(file, 'utf8')) as {
    properties?: { kind?: { default?: string }; spec?: Schema }
  }))
  return new Map(schemas.map(({ properties }) => {
    const widgetData = properties?.spec?.properties?.widgetData
    // gen-crds writes its own text on this one property, whatever the schema file says
    const allowed = widgetData?.properties?.allowedResources
    if (allowed) {
      allowed.description = ALLOWED_RESOURCES_DESCRIPTION
    }
    return [properties?.kind?.default ?? '', widgetData]
  }))
}

const build = async (): Promise<{ kinds: string; slots: string }> => {
  const files = (await glob(CRD_GLOB)).sort()
  if (!files.length) {
    throw new Error(`no widget CRDs matched ${CRD_GLOB}`)
  }

  // Read them all first: the loop that follows is pure, and reading inside it is what the
  // no-await-in-loop rule is about.
  const sources = await Promise.all(files.map(async (file) => ({
    doc: yaml.load(await fs.readFile(file, 'utf8')) as CrdDoc,
    file,
  })))

  const originals = await sourceSchemas()
  const entries: string[] = []
  const slotEntries: string[] = []
  for (const { doc, file } of sources) {
    const kind = doc.spec?.names?.kind ?? basename(file).replace('.crd.yaml', '')
    const plural = doc.spec?.names?.plural
    const widgetData = withFullDescriptions(widgetDataOf(doc), originals.get(kind)) as Schema | undefined
    if (!plural || !widgetData) {
      // Refused rather than guessed: a plural derived from the kind is wrong for a good number of
      // them, and a kind with no widgetData schema is not something this builder can author.
      console.warn(`skipping ${kind}: no plural or no widgetData schema`)
      continue
    }
    const slots = namedSlots(widgetData)
    if (slots.length) {
      slotEntries.push(`  ${kind}: ${JSON.stringify(slots)},`)
    }
    entries.push([
      `  ${kind}: {`,
      `    plural: ${JSON.stringify(plural)},`,
      `    container: ${holdsChildren(widgetData)},`,
      `    slots: ${JSON.stringify(slots)},`,
      `    accepts: ${JSON.stringify(widgetData.properties?.allowedResources?.items?.enum ?? null)},`,
      `    required: ${JSON.stringify(widgetData.required ?? [])},`,
      `    schema: ${JSON.stringify(widgetData)},`,
      '  },',
    ].join('\n'))
  }

  const slotsModule = [
    '/* eslint-disable */',
    '// GENERATED by scripts/gen-widget-kinds.ts from helm/frontend-crds/templates/*.crd.yaml.',
    '// Do not edit by hand: `npm run gen-widget-kinds` rewrites it, and CI re-derives and diffs.',
    '',
    '/** The kinds with NAMED single-reference slots, a part of widgetKinds.generated small enough to start with. */',
    'export const WIDGET_SLOTS: Record<string, readonly string[]> = {',
    slotEntries.join('\n'),
    '}',
    '',
  ].join('\n')

  const kindsModule = [
    '/* eslint-disable */',
    '// GENERATED by scripts/gen-widget-kinds.ts from helm/frontend-crds/templates/*.crd.yaml.',
    '// Do not edit by hand: `npm run gen-widget-kinds` rewrites it, and CI re-derives and diffs.',
    '//',
    '// See the generator for WHY this is derived at build time rather than discovered at runtime.',
    '',
    'export interface WidgetKind {',
    '  /** The CRD plural — what a parent writes in resourcesRefs and allowedResources. */',
    '  plural: string',
    '  /** Holds ORDERED child references (widgetData.items[].resourceRefId), so a drop may target it. */',
    '  container: boolean',
    '  /** NAMED single-reference slots — a Card\'s cover, a Layout\'s header. Each holds one refId. */',
    '  slots: readonly string[]',
    '  /** What this KIND can ever hold, from its CRD enum. null: it declares no children. */',
    '  accepts: readonly string[] | null',
    '  /** widgetData fields the CRD REQUIRES — what a drop has to ask for before it can create one. */',
    '  required: readonly string[]',
    '  /** The widgetData schema, for the drop form. It is JSON Schema, which SchemaForm renders. */',
    '  schema: Record<string, unknown>',
    '}',
    '',
    'export const WIDGET_KINDS: Record<string, WidgetKind> = {',
    entries.join('\n'),
    '}',
    '',
  ].join('\n')

  return { kinds: kindsModule, slots: slotsModule }
}

const main = async (): Promise<void> => {
  const next = await build()
  const outputs = [[OUTPUT, next.kinds], [SLOTS_OUTPUT, next.slots]]
  if (!process.argv.includes('--check')) {
    await Promise.all(outputs.map(([path, text]) => fs.writeFile(path, text, 'utf8')))
    outputs.forEach(([path]) => console.log(`wrote ${path}`))
    return
  }
  const stale = (await Promise.all(outputs.map(async ([path, text]) => (await fs.readFile(path, 'utf8').catch(() => '') === text ? [] : [basename(path)])))).flat()
  if (stale.length) {
    console.error(`${stale.join(' and ')} out of date with the widget CRDs.`)
    console.error('Run `npm run gen-widget-kinds` and commit the result.')
    process.exit(1)
  }
  console.log('widget kinds are in step with the CRDs')
}

void main()
