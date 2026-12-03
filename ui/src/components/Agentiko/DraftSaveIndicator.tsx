/**
 * "Saved · HH:MM" — the builder header's word on the held draft's record (useDraftAutosave).
 *
 * THREE STATES AND NOTHING ELSE. Saving while a write is in flight; Saved with the time of the last
 * write that LANDED; Not saved with the apiserver's reason when one did not — never silent, because
 * a person who believes their work is stored closes the tab. Before the first save, and when the
 * install has no sandbox to save into (`off`), it shows nothing: there is no claim to make yet.
 *
 * A builder shows only its OWN kind's status: a page held while the blueprint builder is open is
 * not this builder's draft, and its "Saved" would be read as the chart's.
 */
import { CheckOutlined } from '@ant-design/icons'

import { findBuilderOf } from '../../builders/builderRegistry'
import { findDraftKindPlugin } from '../../builders/draftKinds'
import { draftNoun } from '../../builders/draftNoun'
import { t } from '../../i18n'
import { formatClock } from '../../utils/dateFormat'

import type { DraftKind } from './blueprintDraftStore'
import styles from './DraftSaveIndicator.module.css'
import { draftKeptOnClose, type DraftSaveStatus, useDraftSaveStatus } from './draftSaveStatus'

/** HH:MM, 24-hour, the viewer's zone — the mockup's format (utils/dateFormat). */
export const savedClock = (iso: string): string => formatClock(iso)

/** The indicator's text for a status, or null when it shows nothing. Pure, so the states are testable. */
export const saveIndicatorText = (status: DraftSaveStatus, kind: DraftKind): string | null => {
  if (status.kind !== kind) {
    return null
  }
  switch (status.phase) {
    case 'saving':
      return t('app.agentiko.draft-save.saving')
    case 'saved':
      return status.savedAt ? t('app.agentiko.draft-save.saved-at', { time: savedClock(status.savedAt) }) : t('app.agentiko.draft-save.saved')
    case 'error':
      return t('app.agentiko.draft-save.not-saved', { reason: status.reason ?? t('app.agentiko.draft-save.failed') })
    default:
      return null
  }
}

const DraftSaveIndicator = ({ kind }: { kind: DraftKind }) => {
  const status = useDraftSaveStatus()
  const text = saveIndicatorText(status, kind)
  if (!text) {
    return null
  }
  const tone = { error: styles.error, saved: styles.saved }[status.phase as 'error' | 'saved'] ?? ''
  return (
    <span aria-live='polite' className={`${styles.indicator} ${tone}`.trim()} role='status'>
      {status.phase === 'saved' ? <CheckOutlined aria-hidden /> : null}
      {text}
    </span>
  )
}

/**
 * The Close-draft confirm's words. CLOSE IS NOT DISCARD when the draft has a record: it stays stored,
 * to resume from the drafts list, and only its preview goes. Without one (no sandbox, or the last
 * save failed) the files go with the close — and the confirm must still say that.
 *
 * BY THE BUILDER'S PREVIEW MODE (T3, frontend#409), not by a fixed pair of kinds: a draft previewed
 * by applying it into the sandbox (the page) loses its sandbox preview; one previewed by a render (a
 * blueprint chart, a controller) loses its render, and is named by its draft-kind plugin's word.
 */
export const closeDraftCopy = (kind: DraftKind): { kept: string; lost: string } => {
  if (findBuilderOf(kind)?.preview.mode === 'sandbox-apply') {
    return {
      kept: t('app.agentiko.close-draft.sandbox.kept'),
      lost: t('app.agentiko.close-draft.sandbox.lost'),
    }
  }
  const plugin = findDraftKindPlugin(kind)
  const noun = (plugin ? draftNoun(plugin, 'short') : null) ?? t('app.agentiko.close-draft.noun-default')
  return {
    kept: t('app.agentiko.close-draft.kept', { noun }),
    lost: t('app.agentiko.close-draft.lost', { noun }),
  }
}

export const useCloseDraftCopy = (kind: DraftKind): { okText: string; title: string } => {
  const kept = draftKeptOnClose(useDraftSaveStatus(), kind)
  const copy = closeDraftCopy(kind)
  return kept ? { okText: t('app.agentiko.close-draft.ok-close'), title: copy.kept } : { okText: t('app.agentiko.close-draft.ok-discard'), title: copy.lost }
}

export default DraftSaveIndicator
