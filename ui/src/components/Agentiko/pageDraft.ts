/**
 * W4 PORTAL-BUILDER (FE-P2) — the authored-PAGE held-draft seam.
 *
 * The page analogue of blueprintDraftStore (FE-BP1). A `previewPage` whose widget CR objects
 * were accepted is HELD client-side as a `{path: yaml}` file map — EXACTLY the shape
 * blueprintDraftStore already holds — so the SAME machinery publishes it: one BuilderPublish claim
 * carries the held files verbatim, the blueprint preview-GATE denies a publish unless the SAME page
 * was previewed this thread, and stampAuthorship marks the claim. The page's widget CRs therefore
 * reach the cluster ONLY via git (→ the page set's own repo → merge → OCI → its composition renders
 * them) — NEVER hand-applied (applyResourceSet's isSandboxOnlyTarget guard already denies that).
 *
 * A PAGE SET IS ITS OWN CHART. It used to be a handful of loose widget CRs posted into the portal's
 * one chart, which meant every page a person authored rode the portal's release cadence and grew
 * the one Helm release record that is already at 94% of its 1 MiB Secret ceiling — a ceiling the
 * portal has crossed once, after which Helm silently stopped recording releases. Emitting a chart
 * per page set means the keys held here are chart-relative from the start (`Chart.yaml`,
 * `values.schema.json`, `templates/…`), exactly as a blueprint's always were, and everything
 * downstream commits them verbatim rather than routing them somewhere.
 *
 * Pure module (js-yaml + string helpers, no React/network/module-state). The provider owns the
 * shared held-draft store; the previewPage branch in finalize populates it via these helpers.
 */

import { dump, loadAll } from 'js-yaml'

import { compositionKind } from '../../pages/BlueprintBuilder/chartIdentity'
import { ociChartLocation } from '../../pages/BlueprintBuilder/startChart'

import type { BlueprintDraftHeld } from './blueprintDraftStore'
import { CHART_ICON, CHART_KEYWORD, KRATEO_KIND_ANNOTATION } from './chartPublishing'

/** Where a page chart keeps its widget CRs — the same place any Helm chart keeps its templates. */
export const PAGE_TEMPLATES_DIR = 'templates'

/** The chart-relative key for one of a page's widget CRs: `templates/<kind-lower>.<name>.yaml`. */
export const pageDraftSlug = (kind: string, name: string): string =>
  `${PAGE_TEMPLATES_DIR}/${kind.toLowerCase()}.${name}.yaml`

/** The page ENTRY, at its chart-relative key. previewPageV2 refuses a draft set without one. */
const PAGE_ROOT_KEY = /^templates\/flex\.page-([a-z0-9-]+)\.yaml$/i

/**
 * The chart metadata a page set ships with.
 *
 * `version: CHART_VERSION` is the placeholder the org's release workflow substitutes from the git
 * tag — the same convention portal-builder-template and every Krateo chart use. Writing a real
 * version here would mint a chart claiming a version nothing published.
 *
 * The NAME becomes the generated CRD's Kind, so it is the page slug: a page set called
 * `fleet-health` installs as `FleetHealth`. That is also why it must be a valid DNS name, which the
 * slug already is.
 *
 * THE PUBLISHING STANDARD'S FIELDS (chartPublishing.ts): the https icon the blueprints index
 * requires, the one `page-set` keyword, and `krateo.io/kind: page-set`, which routes the chart to the
 * index's `pages` channel and keeps page sets off the Marketplace. `sources` is added at publish,
 * once the destination repository is confirmed.
 */
export const pageChartYaml = (slug: string): string => {
  // Built by assignment: the lint alphabetises object literals, and a file's key order is its format.
  const chart: Record<string, unknown> = {}
  chart.apiVersion = 'v2'
  chart.appVersion = 'CHART_VERSION'
  chart.description = `Krateo Composable Portal pages — ${slug}.`
  chart.name = slug
  chart.icon = CHART_ICON
  chart.type = 'application'
  chart.version = 'CHART_VERSION'
  chart.keywords = [CHART_KEYWORD.page]
  chart.annotations = { [KRATEO_KIND_ANNOTATION]: CHART_KEYWORD.page }
  return dump(chart, { lineWidth: -1, noRefs: true, sortKeys: false })
}

/**
 * The generated CRD's spec, which is what `values.schema.json` IS — core-provider reads this file
 * and turns it into the CRD, so a chart without one can be published and can never be installed.
 *
 * Deliberately closed (`additionalProperties: false`) and EMPTY of deployer settings: the pages in
 * this chart are static CRs with nothing to parameterise.
 *
 * IT USED TO CARRY A `tiers.common` NAMESPACE KNOB, a copy of the portal chart's tiers model
 * (krateo-platformops/portal#261). That model is gone, and this is why it was never needed here:
 * a page set is installed BY a composition, so the release namespace already IS the namespace the
 * deployer chose when they created the CR. The knob asked a second time, in the install form, for
 * something the form's own target had already decided — and the portal's sidebar now DISCOVERS the
 * namespaces a caller may read page roots in, so nothing has to be told where the pages went.
 *
 * `global` is declared because the root is closed and a value nobody fills in still arrives.
 * composition-dynamic-controller adds a top-level `global` block to the values of EVERY render
 * (plumbing `InjectGlobalValues`: compositionName, compositionNamespace, compositionKind and seven
 * more), and Helm validates the values against this file before it renders. Without the
 * declaration a closed root refuses that block, so every composition of a registered page set
 * failed its install and created no page, after a publish, a merge, a release and a Register that
 * all went green. It stays OPEN (no nested additionalProperties) because the controller, not this
 * chart, decides which keys it carries. The blueprint lint refuses the same closed root in an
 * authored schema ([CDC-GLOBAL], lintValuesSchemaRoot); generatedValuesSchemas.test.ts runs that
 * check on this generator too, so the two cannot drift apart.
 */
export const pageValuesSchema = (slug: string): string => `${JSON.stringify({
  $schema: 'http://json-schema.org/draft-07/schema#',
  additionalProperties: false,
  description: `Krateo Composable Portal pages — ${slug}.`,
  properties: {
    global: {
      description: 'Set by composition-dynamic-controller on every render (composition name, namespace, kind, ...); not for a deployer to fill in.',
      type: 'object',
    },
  },
  title: slug,
  type: 'object',
}, null, 2)}\n`

/**
 * The repo path for ONE held page file — now the identity function, and kept only so the seam has
 * a name while callers migrate.
 *
 * It used to prefix `helm/portal/templates/`, because a page's held keys were bare identity tokens
 * and its files were destined for the PORTAL's chart. A page set is its own chart now: its keys are
 * already chart-relative (`templates/flex.page-x.yaml`, `Chart.yaml`), exactly as a blueprint's
 * always were, so there is nothing left to route. Prefixing them a second time is precisely the
 * double-prefix bug this module used to warn about, with the sides swapped.
 */
export const pagePublishPath = (key: string): string => key

/** The page slug from its `flex.page-<slug>.yaml` root, else null (no root flex → no route → no nav). */
export const pageRootSlug = (files: Record<string, string>): string | null => {
  const root = Object.keys(files).find((key) => PAGE_ROOT_KEY.test(key))
  const matched = root?.match(PAGE_ROOT_KEY)
  return matched ? matched[1].toLowerCase() : null
}

/**
 * A previewed page's widget CR objects → the `{slug: yaml}` file map the publish substitutes.
 * Refuses (null) a page whose any CR is missing `kind` or `metadata.name` — without both there
 * is no stable file path, and a page publish must not fabricate one. YAML is serialized here so
 * the model never has to reproduce the bytes at publish time (published == previewed).
 *
 * #106 — when the page has a `flex.page-<slug>.yaml` root, ALSO emit its nav fragment (keyed
 * `nav-fragment.<slug>.yaml`) so the builder can publish the sidebar entry WITH the page (no manual
 * menu edit). Derived from the SAME held files at record- and publish-time → part of the
 * previewed==published byte set the gate enforces.
 */
/**
 * The `CompositionDefinition` that REGISTERS a published page set, written at the repo root.
 *
 * Without one, a page set releases to OCI and nothing ever installs it: core-provider generates the
 * CRD from `values.schema.json` and serves it as `composition.krateo.io/v<version>/<plural>`, and
 * only then can a claim of that Kind put the pages on the cluster. The chart alone is inert.
 *
 * It is written at PUBLISH time rather than into the held draft because it is the one file that
 * depends on the DESTINATION — the OCI url is `<owner>/charts/<chart name>` and the release lives
 * in `<owner>/<repo>`, and neither is known until the human confirms them. The repository is taken
 * as confirmed rather than assumed to be the slug: that assumption is what the publish form's
 * repository field exists to override when no template is configured.
 *
 * It lands because the template brings none. This comment used to say it "overwrites the copy a
 * template scaffold brings in", which was never true: the claim commits with `override: false`, so
 * a template's own compositiondefinition.yaml won and this one was skipped. The builder scaffold is
 * chart-free and CD-free for exactly that reason.
 *
 * The version is the release's placeholder, as Chart.yaml's is: the release workflow fills in its
 * tag and attaches that copy to the release. Registering is a PERSON's action, from the portal's
 * builder deliverables list, where the version to enter is the release tag. The header avoids the
 * placeholder's literal spelling on purpose — the release stamps every occurrence in the file, and
 * a comment naming it would read as a version in the attached copy.
 *
 * The owner is lower-cased, as the registry's is — and null without one (ociChartLocation).
 */
export const pageCompositionDefinition = (slug: string, owner: string, repo: string): string | null => {
  const url = ociChartLocation(owner, slug)
  return url ? `# REGISTERS this page set: core-provider pulls the chart, generates the CRD from values.schema.json
# and serves the Kind ${compositionKind(slug)} as composition.krateo.io/v<release tag, dots as dashes>.
# Register it from the portal once a release is green (builder deliverables -> Register), entering
# the release tag as the version. The release attaches this file, with its tag filled in, to
# https://github.com/${owner.trim().toLowerCase()}/${repo.trim()}/releases/tag/<tag>.
# On the branch the version below is a placeholder, and registering it as it stands pins a chart
# version that was never published.
apiVersion: core.krateo.io/v1alpha1
kind: CompositionDefinition
metadata:
  name: ${slug}
  namespace: krateo-system
spec:
  chart:
    url: ${url}
    version: CHART_VERSION
` : null
}

/**
 * The namespace every CR this chart ships is created in — resolved at install time, not authoring,
 * so the published chart names no namespace of its own and installs anywhere.
 *
 * It was `{{ include "page.tierNamespace" ... }}` while page sets carried a copy of the portal's
 * tiers model (krateo-platformops/portal#261). The release namespace is what that helper resolved
 * to on every install that did not set a tier, i.e. every install — and it is the namespace the
 * composition that installs this chart was created in, which is the deployer's actual choice.
 */
const RELEASE_NAMESPACE = '{{ .Release.Namespace }}'

/**
 * `spec.resourcesRefs.items[]` with sibling refs pointed at the release namespace instead of the
 * authoring one. Returns a partial spread — `{}` when there is nothing to retarget — so a CR with
 * no refs, or only external ones, is dumped exactly as it was held.
 */
const retargetRefs = (cr: Record<string, unknown>, shipped: ReadonlySet<string>): Record<string, unknown> => {
  const spec = cr.spec && typeof cr.spec === 'object' ? cr.spec as Record<string, unknown> : null
  const refs = spec?.resourcesRefs && typeof spec.resourcesRefs === 'object' ? spec.resourcesRefs as Record<string, unknown> : null
  if (!Array.isArray(refs?.items)) {
    return {}
  }
  const items: unknown[] = (refs.items as unknown[]).map((item) => {
    const ref = item && typeof item === 'object' ? item as Record<string, unknown> : null
    return ref && typeof ref.name === 'string' && shipped.has(ref.name) ? { ...ref, namespace: RELEASE_NAMESPACE } : item
  })
  return { spec: { ...spec, resourcesRefs: { ...refs, items } } }
}

export const pageDraftFiles = (widgets: readonly unknown[]): Record<string, string> | null => {
  if (!Array.isArray(widgets) || widgets.length === 0) {
    return null
  }
  // Which CRs this chart SHIPS, by name. A parent declares each child with an explicit namespace,
  // and only the refs pointing at a sibling in this chart may be re-templated: a widget put on the
  // page by "Place existing" lives in a namespace of its own that this chart neither creates nor
  // moves, so rewriting its ref would point the page at a resource that isn't there.
  const shipped = new Set(
    widgets.map((entry) => (entry as { metadata?: { name?: unknown } })?.metadata?.name)
      .filter((name): name is string => typeof name === 'string' && name.length > 0),
  )
  const files: Record<string, string> = {}
  for (const entry of widgets) {
    const cr = entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as Record<string, unknown>) : null
    if (!cr) {
      return null
    }
    const kind = typeof cr.kind === 'string' ? cr.kind.trim() : ''
    const metadata = cr.metadata && typeof cr.metadata === 'object' ? (cr.metadata as Record<string, unknown>) : null
    const name = metadata && typeof metadata.name === 'string' ? metadata.name.trim() : ''
    if (!kind || !name) {
      return null
    }
    // TEMPLATED namespace, on the way OUT only. The draft objects keep the real namespace they
    // were authored in, because that is what the preview sandbox rewrites and renders; the CHART
    // must not hardcode it, or every installation of this page set lands in whichever namespace the
    // author happened to be working in. Writing the include here rather than into the held object
    // keeps those two readers from having to share one value that cannot suit both.
    //
    // Both namespaces move together or the page breaks in a way nothing reports: the CRs install
    // into the release namespace, but a parent still naming the authoring namespace resolves its
    // children somewhere else — a page that renders empty, with every resource present and healthy.
    files[pageDraftSlug(kind, name)] = dump(
      { ...cr, metadata: { ...metadata, namespace: RELEASE_NAMESPACE }, ...retargetRefs(cr, shipped) },
      { lineWidth: -1, noRefs: true, sortKeys: false },
    )
  }
  if (!Object.keys(files).length) {
    return null
  }

  // THE CHART, not just its templates. A page set publishes as its own Helm chart now, which is
  // what lets it ship on its own cadence instead of forcing a portal release for every authored
  // page — and what keeps it out of the portal's release record, which sits at 94% of the 1 MiB
  // Secret cap that already forced one split.
  //
  // Both files are REQUIRED, for different reasons. Without Chart.yaml there is no chart at all.
  // Without values.schema.json core-provider cannot build the CRD, so the chart publishes, merges,
  // releases, and then wedges the CompositionDefinition at Ready=False — several layers and one
  // merge away from the cause.
  const slug = pageRootSlug(files)
  if (!slug) {
    // No `page-<slug>` root means no page ENTRY, and nothing to name the chart after. Refusing
    // beats emitting a chart called after whichever file happened to sort first.
    return null
  }
  files['Chart.yaml'] = pageChartYaml(slug)
  files['values.schema.json'] = pageValuesSchema(slug)
  // Written even though there is nothing to set, because `helm lint` says so for a chart without
  // one. It says what it says rather than being empty: a reader who opens values.yaml looking for
  // the namespace knob that page sets used to carry (portal#261's `tiers.common`) gets told where
  // the namespace comes from instead of finding a blank file.
  files['values.yaml'] = '# Nothing to set.\n'
    + '#\n'
    + '# Every CR this page set ships is created in the release namespace — the namespace of the\n'
    + '# composition that installs it — and the portal sidebar discovers page roots in whichever\n'
    + '# namespaces a signed-in caller may read them.\n'
    + '#\n'
    + '# `global` is set by composition-dynamic-controller on every render, not by a deployer.\n'
  return files
}

/**
 * True iff a held draft was authored by the PAGE builder.
 *
 * Reads the kind the writer recorded rather than sniffing the file set. It used to be
 * `!('Chart.yaml' in files)` — sound only while a page was a bag of widget CRs and could never
 * carry a chart. A page that ships as its own chart inverts that test silently, so the fact is
 * carried now instead of re-derived from a coincidence.
 */
/** A template of a page draft that is no widget to the builder, and why. It stays in the draft and is published as it is. */
export type UnreadableFile =
  | { file: string; why: 'helm' | 'not-widget' }
  /** `line` is absent when the parser names none. */
  | { file: string; why: 'yaml'; line?: number }

/** A template of the chart: YAML under templates/, not a Helm partial (`_name`). Everything else in a chart is no widget by design. */
const isTemplateFile = (file: string): boolean =>
  file.startsWith(`${PAGE_TEMPLATES_DIR}/`) && /\.ya?ml$/.test(file) && !file.slice(file.lastIndexOf('/') + 1).startsWith('_')

const asWidget = (document: unknown): Record<string, unknown> | null => {
  const cr = document && typeof document === 'object' && !Array.isArray(document) ? (document as Record<string, unknown>) : null
  const metadata = cr?.metadata && typeof cr.metadata === 'object' ? (cr.metadata as Record<string, unknown>) : null
  return cr && typeof cr.kind === 'string' && cr.kind && metadata && typeof metadata.name === 'string' && metadata.name ? cr : null
}

/**
 * The widgets of a page draft, every document of every template, and the templates the builder had to leave something out of.
 * An empty file, a file of comments only and an empty document are neither.
 */
export const readPageDraft = (files: Record<string, string>): { unreadable: UnreadableFile[]; widgets: Record<string, unknown>[] } => {
  const widgets: Record<string, unknown>[] = []
  const unreadable: UnreadableFile[] = []
  for (const file of Object.keys(files).filter(isTemplateFile).sort()) {
    const templated = files[file].includes('{{')
    let documents: unknown[]
    try {
      documents = loadAll(files[file])
    } catch (error) {
      const line = (error as { mark?: { line?: number } }).mark?.line
      unreadable.push(templated ? { file, why: 'helm' } : { file, why: 'yaml', ...(line === undefined ? {} : { line: line + 1 }) })
      continue
    }
    const present = documents.filter((document) => document !== null && document !== undefined)
    const read = present.map(asWidget).filter((cr): cr is Record<string, unknown> => cr !== null)
    widgets.push(...read)
    if (read.length < present.length) {
      unreadable.push({ file, why: templated ? 'helm' : 'not-widget' })
    }
  }
  return { unreadable, widgets }
}

/**
 * The INVERSE of pageDraftFiles: the held tree back to the widget CRs it was built from.
 *
 * WHY THIS HAS TO EXIST. `pageDraftFiles` is where a set of CRs becomes a chart, and until now that
 * was a one-way door: the builder's canvas reads the held YAML, but the only consumer that needed
 * OBJECTS — the preview apply — was handed them by whoever started the draft and never asked again.
 * So the sandbox was seeded once and then drifted from the draft with every edit, which is exactly
 * as wrong as it sounds: a Row dragged onto the canvas was in the tree, in the files and in the
 * publish set, and absent from the thing labelled "Rendered (live)".
 *
 * THE TEMPLATED NAMESPACE COMES BACK AS-IS, deliberately. `pageDraftFiles` writes
 * `{{ .Release.Namespace }}` into metadata.namespace so the CHART does not hardcode an authoring
 * namespace. Reversing that here would mean guessing which namespace it came from.
 * It does not need reversing: `rewriteDraftsForSandbox` FORCES the namespace to the sandbox before
 * anything is applied, so the include is overwritten rather than resolved. Anything that starts
 * applying these objects WITHOUT that rewrite has to resolve the namespace itself first.
 *
 * Non-template files (Chart.yaml, values) are not widgets and are skipped. A file
 * that does not parse, or parses to something that is not a CR, is skipped rather than failing the
 * whole set: one malformed file should cost its own widget, not the preview.
 */
export const pageDraftWidgets = (files: Record<string, string>): Record<string, unknown>[] => readPageDraft(files).widgets

export const isPageDraft = (held: Pick<BlueprintDraftHeld, 'kind'>): boolean => held.kind === 'page'

/**
 * The inverse of `pagePublishPath` — now trivial, and kept because `updateDisplayedFile` still
 * calls it and blueprint drafts still need the `path in files` check.
 *
 * A page's key used to differ from the path the drawer displayed, so an edit coming BACK from the
 * UI had to be inverted before the store would accept it. Both are chart-relative now, so the
 * first branch matches for a page exactly as it always did for a blueprint, and the page-specific
 * inversion below is unreachable — left as an explicit null rather than silently falling through.
 */
export const heldKeyForDisplayedPath = (path: string, held: BlueprintDraftHeld): string | null =>
  (path in held.files ? path : null)

/**
 * The page's STABLE identity for the preview-gate (`page:<root-slug>`): the root page flex
 * (`flex.page-<slug>.yaml`, the portal's page-root convention), else the first CR's slug. Computed
 * identically at record-time (previewPage) and publish-time from the SAME held files, so the
 * gate match is deterministic. A publish whose held page was never previewed → identity absent
 * from the gate's previewed set → DENIED (same invariant as the blueprint gate).
 */
export const pageDisplayName = (files: Record<string, string>): string => {
  const root = Object.keys(files).find((key) => PAGE_ROOT_KEY.test(key))
  // The root, or nothing. It used to fall back to `slugs[0]`, which was harmless while every key
  // was a widget CR and became a bug the moment a page carried a chart: the first key sorts to
  // `Chart.yaml`, so a rootless draft identified itself as `page:Chart`. An identity that names the
  // wrong file is worse than one that admits it does not know — the publish gate matches on it.
  return root ? `page:${root.replace(/^templates\//, '').replace(/\.yaml$/i, '')}` : 'page:draft'
}
