/**
 * Why the held draft cannot be published — shown where the draft is being looked at.
 *
 * A hand edit that makes a draft lint-dirty (a populated object default in values.schema.json,
 * a deleted Chart.yaml) is accepted into the held tree — the person's bytes are kept — and the
 * publish gate is disarmed for it. Without this the edit looked accepted and the next Publish
 * failed with "preview first", which is the wrong reason: previewing again would not help until
 * the file is fixed. The problems ride the held-draft broadcast; this renders them.
 *
 * Asks for a replay on mount, so a surface opened AFTER the draft went dirty still says why.
 *
 * `problems`, when given, is shown INSTEAD of subscribing. A surface that already listens to the
 * broadcast (the Blueprint Builder) passes the list it holds: an alert that mounts because that
 * very broadcast arrived has missed it, and would otherwise say nothing until a replay came back.
 */
import { Alert } from 'antd'
import { useEffect, useState } from 'react'

import { useTranslation } from '../../i18n'
import { type Diagnostic, renderDiagnostic } from '../../pages/ControllerBuilder/diagnostic'

import { onDraftChanged, requestDraftReplay } from './previewDraftChanged'

export const DraftProblemsAlert = ({ diagnostics: givenDiagnostics, problems: given }: { diagnostics?: Diagnostic[]; problems?: string[] } = {}) => {
  const { t } = useTranslation()
  const [heard, setHeard] = useState<string[]>([])
  const [heardDiagnostics, setHeardDiagnostics] = useState<Diagnostic[] | undefined>(undefined)
  const controlled = given !== undefined

  useEffect(() => {
    if (controlled) {
      return undefined
    }
    const stop = onDraftChanged(({ problemDiagnostics, problems: next }) => {
      setHeard(next ?? [])
      setHeardDiagnostics(problemDiagnostics)
    })
    requestDraftReplay()
    return stop
  }, [controlled])

  const diagnostics = controlled ? givenDiagnostics : heardDiagnostics
  // In the viewer's language when the lint is structured; the English lines otherwise.
  const problems = diagnostics?.length ? diagnostics.map(renderDiagnostic) : (given ?? heard)

  if (!problems.length) {
    return null
  }
  return (
    <Alert
      description={<ul>{problems.map((line) => <li key={line}>{line}</li>)}</ul>}
      showIcon
      title={t('app.agentiko.draft-problems.title')}
      type='error'
    />
  )
}
