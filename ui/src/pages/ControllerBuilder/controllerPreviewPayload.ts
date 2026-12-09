/**
 * The preview the Controller Builder shows — the held controller and its last render (T9,
 * frontend#413). ONE builder for both callers, as heldBlueprintPayload is for charts: the provider's
 * answer to a Preview, and the workbench that redraws it after every edit, so the two cannot come to
 * disagree about what a controller preview shows.
 *
 *   Rendered     — the create form of each CRD oasgen-render generated (renderedForms), with what the
 *                  render applies anyway (a skipped security scheme) said above them
 *   Chart files  — the tree the change request commits
 *   Source       — the generated CRDs; a failed preview's problems in the problems alert; first, the
 *                  API the Kinds are served under (`<group>/v1alpha1`, pinned) and each Kind's notices
 *
 * A render that no longer describes the files is kept on screen and said to be old — the same rule
 * the Blueprint Builder's Source follows.
 */
import type { AgentikoPreviewPayload } from '../../components/Agentiko/previewBus'
import type { DraftRenderResultDetail } from '../../components/Agentiko/previewDraftRender'
import { t } from '../../i18n'
import { sameFiles, type LastRender } from '../BlueprintBuilder/heldBlueprintPayload'
import { renderOutcomeCopy, type OutcomeCopy } from '../BlueprintBuilder/renderOutcome'

import type { ControllerModel } from './controllerChart'
import { renderedForms } from './controllerRender'
import { diag, renderDiagnostic, renderEnglish } from './diagnostic'
import { servedAsDiagnostic } from './servedVersion'

export const controllerFilesCaption = (): string => t('app.controller.preview.caption-files')

/** A render that shows as it is: what each tab holds, and that nothing was applied. */
export const controllerRenderedCaption = (): string => t('app.controller.preview.caption-rendered')

/** A render that no longer describes the files. */
export const controllerStaleCaption = (): string => t('app.controller.preview.caption-stale')

/** A render that failed. */
export const controllerFailedCaption = (): string => t('app.controller.preview.caption-failed')

export const renderedPlaceholder = (): string => t('app.controller.preview.placeholder')
export const renderedFailedPlaceholder = (): string => t('app.controller.preview.placeholder-failed')
export const renderedNoFormPlaceholder = (): string => t('app.controller.preview.placeholder-no-form')

const verbLine = (model: ControllerModel): string[] => model.kinds.map((entry) => {
  const resource = (entry.restDefinition.spec as { resource?: { verbsDescription?: { action?: string; method?: string; path?: string }[] } } | undefined)?.resource
  const verbs = (resource?.verbsDescription ?? []).map((verb) => `${verb.action} ${verb.method} ${verb.path}`)
  return t('app.controller.preview.verb-line', { kind: entry.kind, verbs: verbs.length ? verbs.join(' · ') : t('app.controller.preview.no-verbs') })
})

/**
 * The line the Source tab opens with (round 2): the API the Kinds are served under — pinned to
 * v1alpha1 whatever the vendor's info.version says (servedVersion.ts).
 */
export const servedAsLine = (model: ControllerModel): string | null => {
  if (!model.group) { return null }
  return t('app.controller.preview.served-as', { served: renderDiagnostic(servedAsDiagnostic(model.group, model.servedVersion, model.sourceVersion)) })
}

/**
 * What each Kind does that a person should know though nothing refuses it (restDefinitionBuild.ts
 * controllerNotices): a jq valueMapping oasgen ignores on a request, a Kind whose status comes from the
 * findby envelope because it has no get. Said above the forms and in Source.
 */
export const controllerPreviewNotices = (model: ControllerModel): string[] =>
  model.kinds.flatMap((entry) => (entry.validation?.warningDiagnostics ?? [])
    // The skipped schemes are said once, in Auth; the one about all of them has its own alert.
    .filter((warning) => warning.code !== 'security.skipped' && warning.code !== 'auth.no-credentials')
    .map((warning) => {
      const line = renderDiagnostic(warning)
      // Whether the line already names its Kind: the notice says so by its param; a line carried from
      // the shared RestDefinition validator (verbatim) is that validator's own text, so its prefix is read.
      const names = warning.code === 'notice.no-get' ? warning.params.hasKind === 'yes' : typeof warning.params.text === 'string' && warning.params.text.startsWith(entry.kind)
      return names ? line : t('app.controller.preview.notice', { kind: entry.kind, line })
    }))

const captionOf = (files: Record<string, string>, render: LastRender | null): string => {
  if (!render) { return t('app.controller.preview.caption-files') }
  if (render.files && !sameFiles(render.files, files)) { return t('app.controller.preview.caption-stale') }
  return render.problems?.length ? t('app.controller.preview.caption-failed') : t('app.controller.preview.caption-rendered')
}

const placeholderOf = (render: LastRender | null): string => {
  if (!render) { return t('app.controller.preview.placeholder') }
  return render.problems?.length ? t('app.controller.preview.placeholder-failed') : t('app.controller.preview.placeholder-no-form')
}

const initialTabOf = (hasForms: boolean, render: LastRender | null): AgentikoPreviewPayload['initialTab'] => {
  if (hasForms) { return 'rendered' }
  return render?.problems?.length ? 'source' : 'files'
}

/** The Preview answer's notice, in the controller's words (renderOutcomeCopy speaks of a chart). */
export const controllerStaleOutcome = (): string => t('app.controller.preview.stale-outcome')

/** The answer to a controller start with no Kind yet: held, and what Preview needs first. */
export const CONTROLLER_STARTED = renderEnglish(diag('render.started'))

/** The words of an answer in the viewer's language: its diagnostic when it carries one, else its message. */
const localized = (detail: DraftRenderResultDetail): DraftRenderResultDetail => ({
  ...detail,
  message: detail.diagnostic ? renderDiagnostic(detail.diagnostic) : detail.message,
  ...(detail.problemDiagnostics ? { problems: detail.problemDiagnostics.map(renderDiagnostic) } : {}),
})

export const controllerOutcomeCopy = (detail: DraftRenderResultDetail): OutcomeCopy => {
  const heard = localized(detail)
  const copy = renderOutcomeCopy(heard)
  switch (detail.outcome) {
    case 'stale':
      return { ...copy, title: t('app.controller.preview.stale-outcome') }
    case 'rendered':
      return { ...copy, title: t('app.controller.preview.rendered', { count: detail.payload?.objects?.length ?? 0 }) }
    case 'failed':
      return { ...copy, title: t('app.controller.preview.failed', { message: heard.message ?? t('app.controller.preview.failed-default') }) }
    case 'unavailable':
      // A start with nothing to render yet is guidance, not a warning; a render that could not run is one.
      return detail.diagnostic?.code === 'render.started' ? { ...copy, type: 'info' } : copy
    default:
      return copy
  }
}

export const controllerPreviewPayload = (
  files: Record<string, string>,
  model: ControllerModel,
  name: string,
  render: LastRender | null,
): AgentikoPreviewPayload => {
  const forms = render && !render.problems?.length ? renderedForms(render.objects) : []
  const served = servedAsLine(model)
  const notices = controllerPreviewNotices(model)
  const renderedWarnings = [...(render?.renderedWarnings ?? []), ...notices]
  return {
    builder: 'controller',
    caption: captionOf(files, render),
    files: Object.entries(files).map(([path, content]) => ({ content, path })),
    filesLabel: t('app.controller.preview.files-label'),
    // Rendered once it has a form to show; Source after a failed preview (where its caption points);
    // Chart files before any.
    initialTab: initialTabOf(forms.length > 0, render),
    objects: render?.objects ?? [],
    ...(render?.problems?.length ? { problems: render.problems } : {}),
    publishTarget: { base: 'main', note: t('app.controller.preview.publish-note'), repo: name },
    ...(forms.length ? { renderedForms: forms } : { renderedPlaceholder: placeholderOf(render) }),
    ...(renderedWarnings.length ? { renderedWarnings } : {}),
    summary: [...(served ? [served] : []), ...verbLine(model), ...notices],
    title: t('app.controller.preview.title', { name }),
  }
}
