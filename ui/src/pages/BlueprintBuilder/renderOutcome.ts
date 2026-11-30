/**
 * A Preview's answer, in the person's words. Pure.
 *
 * ONLY THE SIGNALS THAT EXIST. The mockup's preview screen (11) shows a verdict of four gate checks —
 * helm lint, schema validation, kube-linter, a server dry run. That verdict is the agent gate's, and
 * the portal cannot see it yet; inventing it here would be pills that say "passed" about checks
 * nobody ran. What the portal does know is the LINT (it refuses before anything is sent) and the
 * RENDER (the blueprint-render RESTAction's answer), so the outcome says exactly those.
 */
import type { DraftRenderResultDetail } from '../../components/Agentiko/previewDraftRender'

import { counted } from './architectureView'
import { t } from '../../i18n'

export interface OutcomeCopy {
  type: 'success' | 'info' | 'warning' | 'error'
  title: string
  /** Lines under the title — the lint problems of a refusal. */
  lines?: string[]
}

/** The stale answer, verbatim across every surface that reports it. */
/** The English value, for callers that compare against it; the copy below reads the catalog. */
export const STALE_OUTCOME = t('app.blueprint.render.stale')

const COPY: Record<DraftRenderResultDetail['outcome'], (detail: DraftRenderResultDetail) => OutcomeCopy> = {
  failed: (detail) => ({
    // A controller preview's failure is a list of problems (controller-render-draft) — said here too.
    ...(detail.problems?.length ? { lines: detail.problems } : {}),
    title: t('app.blueprint.render.failed', { message: detail.message ?? t('app.blueprint.render.failed-default') }),
    type: 'error',
  }),
  refused: (detail) => ({
    lines: detail.problems,
    title: detail.message ?? t('app.blueprint.render.refused-default'),
    type: 'warning',
  }),
  rendered: (detail) => ({
    // Which gates Preview opened with stand-ins, when it did: a render that includes gated
    // resources says so where the person reads the verdict, not only in Source.
    ...(detail.payload?.summary?.length ? { lines: detail.payload.summary } : {}),
    title: t('app.blueprint.render.rendered', { count: detail.payload?.objects?.length ?? 0 }),
    type: 'success',
  }),
  stale: () => ({ title: t('app.blueprint.render.stale'), type: 'info' }),
  unavailable: (detail) => ({
    title: detail.message ?? t('app.blueprint.render.unavailable'),
    type: 'warning',
  }),
}

export const renderOutcomeCopy = (detail: DraftRenderResultDetail): OutcomeCopy => COPY[detail.outcome](detail)
