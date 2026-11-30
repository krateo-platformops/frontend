/**
 * Declared-vs-gated DRIFT, put back. A person's Chart files edit of a gate block — or of the
 * descriptor — can leave a template's gate out of step with templates/architecture.yaml; the held
 * draft's lint (lintHeldDraft) then refuses Preview and Publish and names the template. This is the
 * one control that answers it: regenerate every drifted gate from the descriptor, in one guarded
 * batch, leaving the rest of each template as it is. Nothing renders while nothing has drifted.
 */
import { Button } from 'antd'
import { useMemo, useState } from 'react'

import { emitFilesBatch } from '../../components/Agentiko/previewFilesBatch'
import { useTranslation } from '../../i18n'

import styles from './BlueprintBuilder.module.css'
import { gateDrift, regenerateGates } from './planEdge'

export const GateDriftAction = ({ files }: { files: Readonly<Record<string, string>> }) => {
  const { t } = useTranslation()
  const drifted = useMemo(() => gateDrift(files), [files])
  const [refusal, setRefusal] = useState<string | null>(null)
  if (!drifted.length) {
    return null
  }
  const regenerate = () => {
    const next = regenerateGates(files)
    const outcome = emitFilesBatch({
      edit: Object.fromEntries(drifted.map((path) => [path, next[path]])),
      expect: Object.fromEntries(drifted.map((path) => [path, files[path]])),
      kind: 'blueprint',
    })
    setRefusal(outcome?.ok ? null : t('app.blueprint.drift.refusal', { reason: outcome ? outcome.error : t('app.blueprint.drift.no-provider') }))
  }
  return (
    <div className={styles.driftRow}>
      <Button onClick={regenerate} size='small'>{t('app.blueprint.drift.regenerate', { count: drifted.length })}</Button>
      <span className={styles.fieldText}>{t('app.blueprint.drift.note')}</span>
      {refusal ? <span className={styles.fieldText} role='alert'>{refusal}</span> : null}
    </div>
  )
}
