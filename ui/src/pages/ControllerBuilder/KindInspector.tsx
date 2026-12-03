/**
 * The `restdef-mapping` inspector (T8, frontend#412): the selected Kind, as its RestDefinition says.
 *
 *   - VERBS — each verb's operation, and whether the inference put it there (inferred) or a person did
 *     (confirmed). A verb two operations both look like is a CONFLICT, shown as a choice between them
 *     (or leaving the verb out) and never resolved for the person. What is not a verb is said, the
 *     ACTIONS (a sub-path of an item or of the collection) apart from the rest.
 *   - PATH IDS (round 2) — where each get/update/delete reads its id parameter from: status when the
 *     create returns it (the KOG baseline), spec when the person chooses it. An ambiguous one (keyId or
 *     id), or one segment named two ways, waits for a CONFIRM here — the lint holds Publish until then.
 *   - IDENTIFIERS — from the GET response (or one findby item, with no get), nested fields included;
 *     STATUS FIELDS — what the server assigns; EXCLUDED FROM SPEC — what status carries instead;
 *     COMPARE SCOPE. The served version, kind, group, identifiers and the lists are LOCKED once
 *     published (CEL-immutable: changing one means deleting every resource of the Kind) — marked.
 *   - FINDBY — an envelope with two arrays needs its itemsPath named (oasgen never guesses).
 *   - AUTH — the document's security schemes, generated or skipped and why; the credential is a Secret
 *     a <Kind>Configuration names, never a value in this chart; and which parameters — an api-version
 *     header on every verb, a findby's filter or page size — move to the Configuration instead of
 *     every resource's spec.
 *   - ADVANCED — findby and pagination, fieldMapping, async, and what each verb's body carries: read
 *     here, edited in the file.
 *   - What T7's validator says about the RestDefinition as it will be installed, and its notices.
 */
import { Alert, Button, Checkbox, Collapse, Popconfirm, Radio, Select, Space } from 'antd'

import { dismissButtonProps } from '../../components/DismissButton'
import { t, useTranslation } from '../../i18n'
import styles from '../BlueprintBuilder/BlueprintBuilder.module.css'

import own from './ControllerBuilder.module.css'
import {
  askedOnCreateNotes,
  configurationCandidates,
  exclusionCandidates,
  heldItemsPath,
  heldVerb,
  pathIdBindings,
  pathParamsOutsideSpec,
  pluralOf,
  SERVED_VERSION,
  type CompareScope,
  type ControllerKind,
  type ControllerModel,
} from './controllerChart'
import { type Diagnostic, renderDiagnostic } from './diagnostic'
import { securitySchemeSupport, type OasOperation } from './oasImport'
import {
  envelopeArrays,
  requestBodySchema,
  schemaProperties,
  successResponseSchema,
  VERB_ORDER,
  type RestAction,
} from './operationMapping'
import { operationsInGroup } from './paletteModel'
import { crdVersionName, publishedBeforePinning, servedAsText } from './servedVersion'
import type { ControllerRefusal } from './useControllerWorkbench'

const OMIT = '__omit__'

export type FieldList = 'identifiers' | 'additionalStatusFields' | 'excludedSpecFields'

interface InspectorProps {
  kind: ControllerKind | null
  /** What this Kind's last publish locked, when it was published — its immutable fields, as published. */
  locked: Record<string, unknown> | null
  model: ControllerModel
  refusal: ControllerRefusal | null
  onBindPathParam: (param: string, field: string) => void
  onClear: () => void
  onCompareScope: (scope: CompareScope | null) => void
  onDismissRefusal: () => void
  onOpenFile: (path: string | null) => void
  onRemove: () => void
  onSetItemsPath: (itemsPath: string | null) => void
  onSetVerb: (action: RestAction, choice: { method: string; path: string } | null) => void
  onToggleConfigurationField: (parameter: { name: string; in: string; actions: string[] }) => void
  onToggleField: (list: FieldList, field: string) => void
}

const resourceOf = (kind: ControllerKind): Record<string, unknown> =>
  ((kind.restDefinition.spec as { resource?: Record<string, unknown> } | undefined)?.resource) ?? {}

const stringList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [])

/** The candidates (their reasons in the viewer's language), then anything held that is not one — a hand edit is shown, never dropped. */
const withHeld = (candidates: readonly { field: string; reason: Diagnostic }[], held: readonly string[]): { field: string; reason: string }[] => [
  ...candidates.map((candidate) => ({ field: candidate.field, reason: renderDiagnostic(candidate.reason) })),
  ...held.filter((field) => !candidates.some((candidate) => candidate.field === field)).map((field) => ({ field, reason: t('app.controller.kind.set-in-file') })),
]

const Section = ({ children, locked, title }: { children: React.ReactNode; locked?: boolean; title: string }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.section}>
      <span className={styles.eyebrow}>
        {title}
        {locked ? <span className={own.lockNote}>{t('app.controller.kind.locked-note')}</span> : null}
      </span>
      {children}
    </div>
  )
}

/** `example.io/v1alpha1`, and the vendor's version when the document came with another. */
const servedAs = (model: ControllerModel): string => {
  return servedAsText(model.group, model.servedVersion, model.sourceVersion)
}

const VerbRow = ({ action, kind, onSetVerb, operations }: {
  action: RestAction
  kind: ControllerKind
  onSetVerb: InspectorProps['onSetVerb']
  operations: OasOperation[]
}) => {
  const { t } = useTranslation()
  const held = heldVerb(kind.restDefinition, action)
  const conflict = kind.conflicts.find((entry) => entry.action === action)
  const inferred = kind.inference?.verbs[action]
  const omitted = kind.omitted.includes(action)
  const choose = (value: string) => {
    if (value === OMIT) {
      onSetVerb(action, null)
      return
    }
    const [method, ...rest] = value.split(' ')
    onSetVerb(action, { method, path: rest.join(' ') })
  }
  const selectedWhenUnheld = omitted ? OMIT : undefined
  let status = '—'
  if (conflict) {
    status = t('app.controller.kind.verb.conflict')
  } else if (held) {
    status = inferred && inferred.method === held.method && inferred.path === held.path ? t('app.controller.kind.verb.inferred') : t('app.controller.kind.verb.confirmed')
  } else if (omitted) {
    status = t('app.controller.kind.verb.left-out')
  }
  return (
    <tr data-verb={action}>
      <td className={own.verbAction}>{action}</td>
      <td>
        {conflict ? (
          <Radio.Group aria-label={t('app.controller.kind.verb.which', { action })} onChange={(event) => choose(String(event.target.value))} value={null}>
            <span className={own.choices}>
              {conflict.candidates.map((candidate) => (
                <Radio key={`${candidate.method} ${candidate.path}`} value={`${candidate.method} ${candidate.path}`}>
                  <span className={styles.mono}>{`${candidate.method} ${candidate.path}`}</span>
                </Radio>
              ))}
              <Radio value={OMIT}>{t('app.controller.kind.verb.leave-out', { action })}</Radio>
            </span>
          </Radio.Group>
        ) : (
          <Select
            aria-label={t('app.controller.kind.verb.operation-for', { action })}
            className={styles.mono}
            onChange={choose}
            options={[
              ...operations.map((operation) => ({ label: operation.key, value: operation.key })),
              { label: t('app.controller.kind.verb.leave-out', { action }), value: OMIT },
            ]}
            placeholder={t('app.controller.kind.verb.not-mapped')}
            popupMatchSelectWidth={false}
            size='small'
            value={held ? `${held.method} ${held.path}` : selectedWhenUnheld}
          />
        )}
      </td>
      <td><span className={own.reason}>{status}</span></td>
    </tr>
  )
}

/** Each path parameter a held verb binds to a CR field: where it is read from, and — when ambiguous — the confirm. */
const PathIds = ({ kind, onBindPathParam }: { kind: ControllerKind; onBindPathParam: InspectorProps['onBindPathParam'] }) => {
  const { t } = useTranslation()
  const bindings = pathIdBindings(kind)
  if (!bindings.length) {
    return <p className={styles.fieldText}>{t('app.controller.kind.path-ids.none')}</p>
  }
  return (
    <div className={own.checkList}>
      {bindings.map((binding) => (
        <div data-binding={binding.param} key={binding.param}>
          <Space wrap>
            <span className={styles.mono}>{`{${binding.param}} →`}</span>
            <Select
              aria-label={t('app.controller.kind.path-ids.where', { param: binding.param })}
              className={styles.mono}
              onChange={(value: string) => onBindPathParam(binding.param, value)}
              options={binding.choices.map((choice) => ({ label: choice, value: choice }))}
              popupMatchSelectWidth={false}
              size='small'
              value={binding.field}
            />
            {binding.confirm ? <Button onClick={() => onBindPathParam(binding.param, binding.field)} size='small' type='primary'>{t('app.controller.kind.path-ids.confirm')}</Button> : null}
          </Space>
          <span className={own.reason}>{binding.confirm ? renderDiagnostic(binding.confirm) : t('app.controller.kind.path-ids.reason', { actions: binding.actions.join(', '), reason: renderDiagnostic(binding.reason) })}</span>
        </div>
      ))}
    </div>
  )
}

/** The findby's envelope: two or more arrays and oasgen refuses to guess — the person names the collection. */
const FindbyItems = ({ kind, model, onSetItemsPath }: { kind: ControllerKind; model: ControllerModel; onSetItemsPath: InspectorProps['onSetItemsPath'] }) => {
  const { t } = useTranslation()
  const findby = heldVerb(kind.restDefinition, 'findby')
  const doc = model.spec?.oas.doc
  const arrays = findby && doc ? envelopeArrays(doc, successResponseSchema(doc, findby.method, findby.path)) : []
  const held = heldItemsPath(kind.restDefinition)
  if (arrays.length < 2 && !held) { return null }
  return (
    <Section title={t('app.controller.kind.findby.title')}>
      <span className={own.reason}>
        {t('app.controller.kind.findby.envelope', { arrays: arrays.join(', '), count: arrays.length })}
      </span>
      <Select
        aria-label={t('app.controller.kind.findby.aria')}
        className={styles.mono}
        onChange={(value: string) => onSetItemsPath(value || null)}
        options={[...arrays.map((name) => ({ label: `.${name}`, value: `.${name}` })), { label: t('app.controller.kind.not-set'), value: '' }]}
        placeholder={t('app.controller.kind.findby.choose')}
        popupMatchSelectWidth={false}
        size='small'
        value={held ?? undefined}
      />
    </Section>
  )
}

const Advanced = ({ kind, model }: { kind: ControllerKind; model: ControllerModel }) => {
  const { t } = useTranslation()
  const resource = resourceOf(kind)
  const verbs = Array.isArray(resource.verbsDescription) ? (resource.verbsDescription as Record<string, unknown>[]) : []
  const findby = verbs.find((verb) => verb.action === 'findby')
  const lines = (entries: string[]) => (entries.length ? <ul className={styles.plainList}>{entries.map((line) => <li key={line}>{line}</li>)}</ul> : <p className={styles.fieldText}>{t('app.controller.kind.advanced.not-set')}</p>)
  const bodyFields = (action: RestAction): string[] => {
    const verb = heldVerb(kind.restDefinition, action)
    const doc = model.spec?.oas.doc
    return verb && doc ? Object.keys(schemaProperties(doc, requestBodySchema(doc, verb.method, verb.path))) : []
  }
  return (
    <Collapse
      ghost
      items={[
        {
          children: lines(findby ? [
            t('app.controller.kind.advanced.match-policy', { value: typeof findby.identifiersMatchPolicy === 'string' ? findby.identifiersMatchPolicy : t('app.controller.kind.advanced.not-set-and') }),
            t('app.controller.kind.advanced.items-path', { value: typeof findby.itemsPath === 'string' ? findby.itemsPath : t('app.controller.kind.advanced.not-set-short') }),
            t('app.controller.kind.advanced.pagination', { value: findby.pagination ? JSON.stringify(findby.pagination) : t('app.controller.kind.advanced.not-set-short') }),
          ] : []),
          key: 'findby',
          label: t('app.controller.kind.advanced.findby'),
        },
        {
          children: lines(verbs.flatMap((verb) => (Array.isArray(verb.fieldMapping)
            ? (verb.fieldMapping as Record<string, unknown>[]).map((entry) => `${String(verb.action)}: ${Object.entries(entry).map(([key, value]) => `${key}=${typeof value === 'string' ? value : JSON.stringify(value)}`).join(', ')}`)
            : []))),
          key: 'fieldMapping',
          label: t('app.controller.kind.advanced.field-mapping'),
        },
        {
          children: lines(verbs.filter((verb) => verb.async).map((verb) => `${String(verb.action)}: ${JSON.stringify(verb.async)}`)),
          key: 'async',
          label: t('app.controller.kind.advanced.async'),
        },
        {
          children: lines((['create', 'update'] as const).flatMap((action) => {
            const fields = bodyFields(action)
            return fields.length ? [`${action}: ${fields.join(', ')}`] : []
          })),
          key: 'spec',
          label: t('app.controller.kind.advanced.spec'),
        },
      ]}
      size='small'
    />
  )
}

export const KindInspector = (props: InspectorProps) => {
  const { kind, model, refusal } = props
  const { t } = useTranslation()
  if (!kind) {
    const oas = model.spec?.oas
    return (
      <section aria-label={t('app.blueprint.inspector.title')} className={styles.pane} tabIndex={-1}>
        <div className={styles.paneHead}><span className={styles.paneTitle}>{t('app.blueprint.inspector.title')}</span></div>
        <div className={styles.section}>
          <p className={styles.fieldText}>{t('app.controller.kind.select')}</p>
          <div className={styles.derivedList}>
            <div className={styles.derived}><span className={styles.derivedLabel}>{t('app.controller.kind.spec')}</span><span className={styles.derivedValue}>{oas ? t('app.controller.kind.spec-line', { operations: oas.summary.operations, title: oas.summary.title || t('app.controller.kind.untitled'), version: oas.summary.version }) : '—'}</span></div>
            <div className={styles.derived}><span className={styles.derivedLabel}>{t('app.controller.kind.served-as')}</span><span className={styles.derivedValue}>{model.group ? servedAs(model) : '—'}</span></div>
            <div className={styles.derived}><span className={styles.derivedLabel}>{t('app.controller.kind.calls')}</span><span className={styles.derivedValue}>{model.baseUrl || '—'}</span></div>
          </div>
        </div>
      </section>
    )
  }
  const resource = resourceOf(kind)
  const operations = model.spec ? operationsInGroup(model.spec.oas.operations, kind.group) : []
  const identifiers = stringList(resource.identifiers)
  const statusFields = stringList(resource.additionalStatusFields)
  const excluded = stringList(resource.excludedSpecFields)
  const configured = (Array.isArray(resource.configurationFields) ? resource.configurationFields as Record<string, unknown>[] : [])
    .map((entry) => entry.fromOpenAPI as { name?: string; in?: string } | undefined)
  const schemes = model.spec ? securitySchemeSupport(model.spec.oas.doc) : []
  const parameters = configurationCandidates(model, kind)
  const errors = kind.validation?.errorDiagnostics ?? []
  // Each skipped scheme is said once, in Auth, with its reason; the one about all of them has its own alert.
  const warnings = kind.validation?.warningDiagnostics ?? []
  const unsupported = warnings.some((entry) => entry.code === 'auth.no-credentials')
  const notices = warnings.filter((entry) => entry.code !== 'security.skipped' && entry.code !== 'auth.no-credentials')
  const compareScope = typeof resource.compareScope === 'string' ? resource.compareScope : undefined
  const mapping = kind.held ?? kind.inference
  const unmapped = kind.inference?.unmapped ?? []
  const actions = unmapped.filter((entry) => entry.category === 'action')
  const others = unmapped.filter((entry) => entry.category !== 'action')
  const fromGet = !!mapping?.verbs.get || !mapping?.verbs.findby
  const statusFrom = fromGet ? t('app.controller.kind.from-get') : t('app.controller.kind.from-findby')
  const oas = model.spec?.oas

  return (
    <section aria-label={t('app.controller.inspector.aria')} className={styles.pane} tabIndex={-1}>
      <div className={styles.paneHead}>
        <span className={styles.paneTitle}>{t('app.blueprint.inspector.title')}</span>
        <Button onClick={props.onClear} size='small' type='link'>{t('app.blueprint.node.clear')}</Button>
      </div>
      <div className={styles.section}>
        <span className={styles.eyebrow}>
          {`${model.group}/${model.servedVersion ? crdVersionName(model.servedVersion) : SERVED_VERSION} · ${pluralOf(kind.kind)}`}
          <span className={own.lockNote}>{t('app.controller.kind.identity-locked')}</span>
        </span>
        <span className={`${styles.fieldValue} ${styles.mono}`}>{kind.kind}</span>
        {publishedBeforePinning(model.servedVersion)
          ? <span className={own.reason}>{t('app.controller.kind.served-pinned', { served: servedAs(model) })}</span>
          : null}
        {!publishedBeforePinning(model.servedVersion) && model.sourceVersion
          ? <span className={own.reason}>{t('app.controller.kind.served-fixed', { served: SERVED_VERSION, source: model.sourceVersion })}</span>
          : null}
        <Space wrap>
          <Button onClick={() => props.onOpenFile(kind.path)} size='small'>{t('app.controller.kind.open-file')}</Button>
          <Popconfirm cancelButtonProps={dismissButtonProps} cancelText={t('app.blueprint.empty.keep')} okButtonProps={{ danger: true }} okText={t('app.blueprint.node.remove')} onConfirm={props.onRemove} title={t('app.controller.kind.remove-title', { kind: kind.kind })}>
            <Button danger size='small'>{t('app.controller.kind.remove')}</Button>
          </Popconfirm>
        </Space>
      </div>
      {props.locked ? (
        <Alert
          showIcon
          title={t('app.controller.kind.published', { kind: kind.kind })}
          type='info'
        />
      ) : null}
      {refusal ? <Alert closable onClose={props.onDismissRefusal} showIcon title={refusal.reason} type='error' /> : null}
      {errors.length ? (
        <Alert description={<ul>{errors.map((entry) => <li key={renderDiagnostic(entry)}>{renderDiagnostic(entry)}</li>)}</ul>} showIcon title={t('app.controller.kind.rejected', { count: errors.length, kind: kind.kind })} type='error' />
      ) : null}
      {unsupported ? <Alert showIcon title={t('app.controller.kind.no-credentials')} type='warning' /> : null}
      {notices.length ? <Alert description={<ul>{notices.map((entry) => <li key={renderDiagnostic(entry)}>{renderDiagnostic(entry)}</li>)}</ul>} showIcon title={t('app.controller.kind.accepted-but')} type='warning' /> : null}

      <Section title={t('app.controller.kind.verbs')}>
        <table className={own.verbs}>
          <thead><tr><th>{t('app.controller.kind.col-verb')}</th><th>{t('app.controller.kind.col-operation')}</th><th>{t('app.controller.kind.col-from')}</th></tr></thead>
          <tbody>
            {VERB_ORDER.map((action) => <VerbRow action={action} key={action} kind={kind} onSetVerb={props.onSetVerb} operations={operations} />)}
          </tbody>
        </table>
        {actions.length ? (
          <p className={styles.note}>{t('app.controller.kind.not-verb-action', { keys: actions.map((entry) => entry.key).join('; ') })}</p>
        ) : null}
        {others.length ? (
          <p className={styles.note}>{t('app.controller.kind.not-verb', { items: others.map((entry) => t('app.controller.kind.not-verb-item', { key: entry.key, reason: renderDiagnostic(entry.reason) })).join('; ') })}</p>
        ) : null}
      </Section>

      <Section title={t('app.controller.kind.path-ids.title')}>
        <span className={own.reason}>{t('app.controller.kind.path-ids.intro')}</span>
        <PathIds kind={kind} onBindPathParam={props.onBindPathParam} />
      </Section>

      <FindbyItems kind={kind} model={model} onSetItemsPath={props.onSetItemsPath} />

      <Section locked title={t('app.controller.kind.identifiers.title')}>
        <span className={own.reason}>{t('app.controller.kind.identifiers.from', { source: statusFrom })}</span>
        <div className={own.checkList}>
          {withHeld(mapping?.identifierCandidates ?? [], identifiers).map((candidate) => (
            <Checkbox checked={identifiers.includes(candidate.field)} key={candidate.field} onChange={() => props.onToggleField('identifiers', candidate.field)}>
              <span className={styles.mono}>{candidate.field}</span>
              <span className={own.reason}>{candidate.reason}</span>
            </Checkbox>
          ))}
        </div>
      </Section>

      <Section locked title={t('app.controller.kind.status.title')}>
        <div className={own.checkList}>
          {withHeld(mapping?.statusFieldCandidates ?? [], statusFields).map((candidate) => (
            <Checkbox checked={statusFields.includes(candidate.field)} key={candidate.field} onChange={() => props.onToggleField('additionalStatusFields', candidate.field)}>
              <span className={styles.mono}>{candidate.field}</span>
              <span className={own.reason}>{candidate.reason}</span>
            </Checkbox>
          ))}
          {!(mapping?.statusFieldCandidates.length || statusFields.length) ? <p className={styles.fieldText}>{t('app.controller.kind.status.nothing', { source: fromGet ? t('app.controller.kind.status.get') : t('app.controller.kind.status.findby') })}</p> : null}
        </div>
      </Section>

      <Section locked title={t('app.controller.kind.excluded.title')}>
        <span className={own.reason}>{t('app.controller.kind.excluded.intro')}</span>
        <div className={own.checkList}>
          {withHeld(exclusionCandidates(kind, model), excluded).map((candidate) => (
            <Checkbox checked={excluded.includes(candidate.field)} key={candidate.field} onChange={() => props.onToggleField('excludedSpecFields', candidate.field)}>
              <span className={styles.mono}>{candidate.field}</span>
              <span className={own.reason}>{candidate.reason}</span>
            </Checkbox>
          ))}
          {!(exclusionCandidates(kind, model).length || excluded.length) ? <p className={styles.fieldText}>{t('app.controller.kind.excluded.none')}</p> : null}
        </div>
        {pathParamsOutsideSpec(kind, model).map((note) => <p className={styles.note} key={note.params.param as string}>{renderDiagnostic(note)}</p>)}
        {askedOnCreateNotes(kind, !!props.locked, model.spec?.oas.doc).map((note) => <p className={styles.note} key={note.params.param as string}>{renderDiagnostic(note)}</p>)}
      </Section>

      <Section title={t('app.controller.kind.compare.title')}>
        <Select
          aria-label={t('app.controller.kind.compare.title')}
          onChange={(value: string) => props.onCompareScope(value === 'unset' ? null : value as CompareScope)}
          options={[
            { label: t('app.controller.kind.compare.unset'), value: 'unset' },
            { label: t('app.controller.kind.compare.updatable'), value: 'updatable' },
            { label: 'identifiersAndStatus', value: 'identifiersAndStatus' },
            { label: t('app.controller.kind.compare.full'), value: 'fullSpec' },
          ]}
          size='small'
          value={compareScope ?? 'unset'}
        />
      </Section>

      <Section title={t('app.controller.kind.auth.title')}>
        {oas ? <span className={own.reason}>{t('app.controller.kind.auth.decided', { hasVersion: model.sourceVersion ? 'yes' : 'no', title: oas.summary.title || t('app.controller.kind.untitled'), version: model.sourceVersion ?? '' })}</span> : null}
        {schemes.length ? (
          <ul className={styles.plainList}>
            {schemes.map((scheme) => (
              <li data-scheme={scheme.name} key={scheme.name}>
                <span className={styles.mono}>{scheme.name}</span>
                {t('app.controller.kind.auth.scheme-type', { type: scheme.type })}
                {scheme.supported ? t('app.controller.kind.auth.used', { authKey: scheme.authKey, kind: kind.kind }) : t('app.controller.kind.auth.skipped', { reason: scheme.reason ? renderDiagnostic(scheme.reason) : '' })}
              </li>
            ))}
          </ul>
        ) : <p className={styles.fieldText}>{t('app.controller.kind.auth.none')}</p>}
        {schemes.some((scheme) => scheme.supported) ? (
          <p className={styles.note}>{t('app.controller.kind.auth.credential', { kind: kind.kind })}</p>
        ) : null}
        <span className={styles.eyebrow}>{t('app.controller.kind.auth.fields')}</span>
        {parameters.length ? (
          <div className={own.checkList}>
            {parameters.map((parameter) => (
              <Checkbox
                checked={configured.some((entry) => entry?.name === parameter.name && entry?.in === parameter.in)}
                key={`${parameter.in}:${parameter.name}`}
                onChange={() => props.onToggleConfigurationField(parameter)}
              >
                <span className={styles.mono}>{t('app.controller.kind.auth.parameter', { in: parameter.in, name: parameter.name })}</span>
                <span className={own.reason}>
                  {t('app.controller.kind.auth.read-from', { actions: parameter.actions[0] === '*' ? t('app.controller.kind.auth.every-verb') : parameter.actions.join(', '), kind: kind.kind, nonAuth: parameter.nonAuth ? 'yes' : 'no' })}
                </span>
              </Checkbox>
            ))}
          </div>
        ) : <p className={styles.fieldText}>{t('app.controller.kind.auth.no-parameters')}</p>}
      </Section>

      <Section title={t('app.controller.kind.advanced.title')}>
        <Advanced kind={kind} model={model} />
        <Button onClick={() => props.onOpenFile(kind.path)} size='small' type='link'>{t('app.controller.kind.advanced.edit')}</Button>
      </Section>
    </section>
  )
}

export default KindInspector
