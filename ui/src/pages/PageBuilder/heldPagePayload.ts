/**
 * A preview for a page draft the builder never saw proposed.
 *
 * The builder adopts a page's preview from the preview bus, and only while it is mounted. A draft
 * started or proposed BEFORE it mounted reaches it by replay — files, no payload — and the builder
 * used to answer that with "No draft open" and a Start button the provider silently refused, because
 * a draft was held. So it said the one thing that was false, and offered the one action that could
 * not work, with no way to discard what was actually there.
 *
 * Built from the held files, source-only: no live render is attached to THIS view. The next apply —
 * the start's own, or the re-apply after an edit — brings one, and this view adopts it. (It is also
 * what a just-started page shows while its first apply is on the wire, so the caption claims no
 * history.)
 */
import { pageDisplayName, pageDraftWidgets } from '../../components/Agentiko/pageDraft'
import { buildPagePreviewPayload } from '../../components/Agentiko/previewBridge'
import type { AgentikoPreviewPayload } from '../../components/Agentiko/previewBus'
import { t } from '../../i18n'

/** The English value, for callers that compare against it; the payload reads the catalog. */
export const heldPageCaption = (): string => t('app.page.logic.held-caption')

export const heldPagePayload = (files: Record<string, string>): AgentikoPreviewPayload | null => {
  if (!Object.keys(files).length) {
    return null
  }
  return { ...buildPagePreviewPayload(pageDraftWidgets(files)), caption: t('app.page.logic.held-caption'), title: pageDisplayName(files) }
}
