/**
 * BlastRadiusConfirm — the structured decision surface rendered INSIDE the HITL confirm
 * modal (as modal.confirm's `content`) for every mutating write (W0-2). It replaces the
 * bare "Are you sure?" prompt with: the VERB, the target GVR, the target CLUSTER + NAMESPACE,
 * the object COUNT (1 scalar / N for a W0-4 write-set), and the DIFF (create body / before↔after
 * update / delete identity). The BlastRadius is built upstream by buildBlastRadius (pure), so
 * this component is presentation-only — it takes the already-computed radius and shows it.
 *
 * The modal's Confirm/Cancel buttons are owned by modal.confirm (in useHandleActions); this is
 * only the body. It is deliberately plain markup so it can be rendered in a jsdom RTL test
 * without the antd App context the confirm modal itself needs.
 *
 * NOTE (antd Typography className collapse, see MEMORY): Typography keeps only the FIRST
 * className token, so every styled line here is a plain element with a single class — never a
 * multi-class Typography.
 */

import type { BlastRadius, BlastRadiusDiff, BlastRadiusSet, BlastRadiusSetOp, Gvr } from '../../hooks/blastRadius.types'
import { t, useTranslation } from '../../i18n'
import SharedYamlBlock from '../YamlBlock'

import styles from './BlastRadiusConfirm.module.css'

/** Human phrasing per verb — the plain-language intent shown next to the raw verb tag, and the
 * word the confirm BUTTON names (P18). Exported so the gate's okText cannot drift from the body. */
export const VERB_INTENT: Record<BlastRadius['verb'], string> = {
  // Getters: read when shown, in the locale then in force.
  get DELETE() { return t('app.common.blast-radius.verb.delete') },
  get PATCH() { return t('app.common.blast-radius.verb.update') },
  get POST() { return t('app.common.blast-radius.verb.create') },
  get PUT() { return t('app.common.blast-radius.verb.replace') },
}

/** Render a GVR as the familiar `resource.group/version` (core group → `resource/version`). */
const formatGvr = (gvr: Gvr): string => {
  const head = gvr.group ? `${gvr.resource}.${gvr.group}` : gvr.resource || '—'
  return gvr.version ? `${head}/${gvr.version}` : head
}

/** A payload that says nothing: absent, null, an empty string, an empty object or an empty list. A DELETE sends none, and a box holding `{}` would suggest a body that is not there. */
export const isEmptyPayload = (value: unknown): boolean => {
  if (value === undefined || value === null) { return true }
  if (typeof value === 'string') { return value.trim() === '' }
  if (Array.isArray(value)) { return value.length === 0 }
  return typeof value === 'object' && Object.keys(value).length === 0
}

/** The shared YAML block, placed inside the modal's op list. */
const YamlBlock = ({ label, value }: { label: string; value: unknown }) => <SharedYamlBlock className={styles.yamlBlock} label={label} value={value} />

/** One labelled mono code block (a diff side); omitted by the caller when its value is absent. */
const DiffBlock = ({ label, tone, value }: { label: string; tone: 'before' | 'after'; value: unknown }) => (isEmptyPayload(value) ? null : (
  <div className={styles.diffSide}>
    <div className={tone === 'before' ? styles.diffLabelBefore : styles.diffLabelAfter}>{label}</div>
    {/* Flush with its label: the op list's YamlBlock is indented under its op row, and a diff side has no row to sit under. */}
    <SharedYamlBlock className={styles.diffYaml} label={label} value={value} />
  </div>
))

/** The verb-specific diff surface: create body, before↔after update, or delete identity. */
const DiffView = ({ diff }: { diff: BlastRadiusDiff }) => {
  const { t } = useTranslation()
  if (diff.kind === 'create') {
    return <DiffBlock label={t('app.common.blast-radius.diff.will-create')} tone='after' value={diff.after} />
  }
  if (diff.kind === 'delete') {
    return <DiffBlock label={t('app.common.blast-radius.diff.will-delete')} tone='before' value={diff.before} />
  }
  // update: the current object when one is known, then what the object will be (`after`: a PUT's body, or a merge patch applied to it) or, for
  // a PATCH body that has nothing to be applied to, the change that will be sent. A patch body is never labelled as the object afterwards.
  return (
    <div className={styles.diffPair}>
      {diff.before !== undefined && <DiffBlock label={t('app.common.blast-radius.diff.current')} tone='before' value={diff.before} />}
      {diff.change === undefined
        ? <DiffBlock label={t('app.common.blast-radius.diff.after')} tone='after' value={diff.after} />
        : <DiffBlock label={t('app.common.blast-radius.diff.change')} tone='after' value={diff.change} />}
    </div>
  )
}

/** A plain-language line for what a git-write op ACTUALLY does — the "N writes" a publish makes are
 *  file commits / a branch / a PR, not opaque JSON. Returns null for other kinds (raw preview shown). */
const humanizeOp = (op: BlastRadiusSetOp): string | null => {
  const rec = (value: unknown): Record<string, unknown> | undefined =>
    (value && typeof value === 'object' ? value as Record<string, unknown> : undefined)
  const payload = rec(op.payloadPreview)
  const spec = rec(payload?.spec) ?? payload
  const str = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined)
  switch (op.gvr.resource) {
    case 'compositiondefinitions':
      return op.name ? t('app.common.blast-radius.op.register-blueprint-named', { name: op.name }) : t('app.common.blast-radius.op.register-blueprint')
    case 'gitrefs': {
      const ref = str(spec?.ref)
      return ref ? t('app.common.blast-radius.op.create-branch-named', { name: ref.replace(/^refs\/heads\//, '') }) : t('app.common.blast-radius.op.create-branch')
    }
    case 'pullrequests': {
      const title = str(spec?.title)
      return title ? t('app.common.blast-radius.op.open-change-request-titled', { title }) : t('app.common.blast-radius.op.open-change-request')
    }
    case 'repocontents': {
      const path = str(spec?.path)
      return path ? t('app.common.blast-radius.op.create-file-named', { path }) : t('app.common.blast-radius.op.commit-file')
    }
    case 'builderpublishes': {
      // The SCM-agnostic claim (composition.krateo.io): ONE op that IS the whole change request —
      // the composition pushes the held files to `branch` and the human opens a change request.
      const branch = str(spec?.branch)
      const target = rec(spec?.target)
      const repo = [str(target?.namespace), str(target?.repo)].filter(Boolean).join('/')
      const files = Array.isArray(spec?.files) ? spec.files.length : 0
      return t('app.common.blast-radius.op.publish', { branch: branch ?? '', files, hasBranch: branch ? 'yes' : 'no', hasRepo: repo ? 'yes' : 'no', repo })
    }
    default:
      return null
  }
}

/** Meta line for the SCM-agnostic claim card — file count → branch, read from the claim payload. */
const claimPublishMeta = (op: BlastRadiusSetOp): string => {
  const payload = (op.payloadPreview && typeof op.payloadPreview === 'object' ? op.payloadPreview as Record<string, unknown> : undefined)
  const spec = (payload?.spec && typeof payload.spec === 'object' ? payload.spec as Record<string, unknown> : undefined)
  const files = Array.isArray(spec?.files) ? spec.files.length : 0
  const branch = typeof spec?.branch === 'string' ? spec.branch : ''
  return [files ? t('app.common.blast-radius.count.files', { count: files }) : '', branch ? t('app.common.blast-radius.claim-branch', { branch }) : ''].filter(Boolean).join(' ')
}

/** True when the radius is the aggregated W0-4 set shape (vs a scalar write). */
const isSetRadius = (radius: BlastRadius | BlastRadiusSet): radius is BlastRadiusSet => 'ops' in radius

/** The github.krateo.io write kinds whose SET is really "open a change request": repocontents = a file
 *  commit, gitrefs = a branch, pullrequests = the request itself. When EVERY op is one of these, we present
 *  the set AS a change request (plain-language lines), not a raw "apply N objects" transaction. */
const GIT_PUBLISH_KINDS = new Set(['gitrefs', 'repocontents', 'pullrequests'])

/**
 * The W0-4 SET decision surface. A PUBLISH set — the single `builderpublishes` claim every builder
 * publishes through, OR a set made only of github.krateo.io write kinds (gitrefs/repocontents/
 * pullrequests — a FORM may still write those; Agentiko no longer can) — reads as a CHANGE REQUEST: a plain "Open a change request" summary
 * (branch/files counts) + one plain-language line per op ("Create file …", "Open a change
 * request …"), with the raw GVR dropped — the human decides on WHAT it does, not on kubernetes
 * resource strings. Copy is host-neutral ("change request") because a publish may land as a
 * GitHub PR, a GitLab MR, etc.
 * Any other set keeps the generic verb-chip + GVR + namespace op list. One confirm for the whole
 * ordered set (stops at the first failure).
 */
const SetView = ({ radius }: { radius: BlastRadiusSet }) => {
  const { t } = useTranslation()
  const irreversibleCount = radius.ops.filter((op) => op.irreversible).length
  const isGitPublish = radius.ops.length > 0 && radius.ops.every((op) => GIT_PUBLISH_KINDS.has(op.gvr.resource))
  // The builders' publish: ONE builderpublishes claim POST (composition.krateo.io) that the composition
  // renders into git-provider LocalResources. It gets the SAME "change request" card as a github write
  // set — the human decides on the change request, not on a raw `builderpublishes` GVR.
  const claimOp = radius.ops.length === 1 && radius.ops[0].gvr.resource === 'builderpublishes' ? radius.ops[0] : null
  const isPublish = isGitPublish || claimOp !== null
  const branches = radius.ops.filter((op) => op.gvr.resource === 'gitrefs').length
  const files = radius.ops.filter((op) => op.gvr.resource === 'repocontents').length
  const prs = radius.ops.filter((op) => op.gvr.resource === 'pullrequests').length
  const publishMeta = claimOp ? claimPublishMeta(claimOp) : [
    branches ? t('app.common.blast-radius.count.branches', { count: branches }) : '',
    files ? t('app.common.blast-radius.count.files', { count: files }) : '',
    prs ? t('app.common.blast-radius.count.change-requests', { count: prs }) : '',
  ].filter(Boolean).join(' · ')

  return (
    <div className={styles.root} data-testid='blast-radius-confirm'>
      {isPublish ? (
        <div className={styles.gitCard}>
          <div className={styles.gitHeadline}>{t('app.common.blast-radius.op.open-change-request')}</div>
          <div className={styles.gitMeta}>{t('app.common.blast-radius.publish-meta', { hasMeta: publishMeta ? 'yes' : 'no', meta: publishMeta })}</div>
        </div>
      ) : (
        <>
          <div className={styles.headline}>
            {/* eslint-disable-next-line no-restricted-syntax -- the literal HTTP-verb token the confirm repeats (data-verb carries the same token), not a word of prose */}
            <span className={styles.verb} data-verb='SET'>SET</span>
            <span className={styles.intent}>{t('app.common.blast-radius.set.apply', { count: radius.count })}</span>
          </div>
          <dl className={styles.facts}>
            <div className={styles.factRow}>
              <dt className={styles.factKey}>{t('app.common.blast-radius.fact.objects')}</dt>
              <dd className={styles.factVal} data-testid='blast-radius-count'>{radius.count}</dd>
            </div>
            <div className={styles.factRow}>
              <dt className={styles.factKey}>{t('app.common.blast-radius.fact.order')}</dt>
              <dd className={styles.factVal}>{t('app.common.blast-radius.fact.order-value')}</dd>
            </div>
            {irreversibleCount > 0 && (
              <div className={styles.factRow}>
                <dt className={styles.factKey}>{t('app.common.blast-radius.fact.irreversible')}</dt>
                <dd className={styles.factVal}>{t('app.common.blast-radius.fact.irreversible-value', { count: irreversibleCount })}</dd>
              </div>
            )}
          </dl>
        </>
      )}

      <ol className={styles.opList}>
        {radius.ops.map((op, index) => {
          // The index IS the op identity (dispatch order) — a set radius is immutable once built.
          const human = humanizeOp(op)
          // Humanized (git-write) ops read as a PLAIN-LANGUAGE line — the raw GVR is dropped (it's noise
          // for the human decision, and the full CR is in the preview drawer's Files tab). Non-humanized
          // ops keep the technical one-liner + body preview so nothing is ever hidden.
          return human ? (
            <li className={styles.opRow} data-testid='blast-radius-set-op' key={index}>
              <div className={styles.opHumanRow} data-testid='blast-radius-op-human'>
                <span className={styles.opIndex}>{index + 1}</span>
                <span className={styles.opHumanText}>{human}</span>
                {op.irreversible && <span className={styles.irreversible}>{t('app.common.blast-radius.irreversible')}</span>}
              </div>
            </li>
          ) : (
            <li className={styles.opRow} data-testid='blast-radius-set-op' key={index}>
              <div className={styles.opHead}>
                <span className={styles.opIndex}>{index + 1}</span>
                <span className={styles.verb} data-verb={op.verb}>{op.verb}</span>
                <span className={styles.target}>{formatGvr(op.gvr)}{op.name ? ` · ${op.name}` : ''}</span>
                <span className={styles.opNs}>{op.namespace || '—'}</span>
                {op.irreversible && <span className={styles.irreversible}>{t('app.common.blast-radius.irreversible')}</span>}
              </div>
              {!isEmptyPayload(op.payloadPreview) && (
                <YamlBlock label={`${formatGvr(op.gvr)}${op.name ? ` · ${op.name}` : ''}`} value={op.payloadPreview} />
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export interface BlastRadiusConfirmProps {
  /** the technical details start open: for a caller that already folds this body under its own disclosure */
  detailsOpen?: boolean
  radius: BlastRadius | BlastRadiusSet
}

/**
 * The confirm-modal body. Pure presentation of an already-built BlastRadius: the human reads
 * exactly WHAT (verb+intent), WHERE (gvr+cluster+namespace+name), HOW MANY (count), and the
 * CHANGE (diff) before clicking Confirm. A W0-4 set radius renders the ordered op list
 * (SetView) instead of the scalar diff.
 */
const BlastRadiusConfirm = ({ detailsOpen = false, radius }: BlastRadiusConfirmProps) => {
  const { t } = useTranslation()
  if (isSetRadius(radius)) {
    return <SetView radius={radius} />
  }

  const { cluster, count, diff, gvr, name, namespace, verb } = radius

  return (
    <div className={styles.root} data-testid='blast-radius-confirm'>
      <div className={styles.headline}>
        <span className={styles.sentence} data-verb={verb}>
          {t('app.common.blast-radius.headline', { hasName: name ? 'yes' : 'no', hasNamespace: namespace ? 'yes' : 'no', name: name ?? '', namespace: namespace ?? '', verb })}
        </span>
      </div>

      {/* The target as the API names it: for the person who needs it, one click away, not the first thing read. */}
      <details className={styles.details} open={detailsOpen}>
        <summary className={styles.detailsSummary}>{t('app.common.blast-radius.details')}</summary>
        <dl className={styles.facts}>
          <div className={styles.factRow}>
            <dt className={styles.factKey}>{t('app.common.blast-radius.fact.resource')}</dt>
            <dd className={styles.factVal}>{formatGvr(gvr)}</dd>
          </div>
          <div className={styles.factRow}>
            <dt className={styles.factKey}>{t('app.common.blast-radius.fact.cluster')}</dt>
            <dd className={styles.factVal}>{cluster}</dd>
          </div>
          <div className={styles.factRow}>
            <dt className={styles.factKey}>{t('app.common.blast-radius.fact.namespace')}</dt>
            <dd className={styles.factVal}>{namespace || '—'}</dd>
          </div>
          <div className={styles.factRow}>
            <dt className={styles.factKey}>{t('app.common.blast-radius.fact.objects')}</dt>
            <dd className={styles.factVal} data-testid='blast-radius-count'>{count}</dd>
          </div>
        </dl>
      </details>

      <DiffView diff={diff} />
    </div>
  )
}

export default BlastRadiusConfirm
