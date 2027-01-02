/**
 * "Start a controller" (T8, frontend#412) — the mirror of StartChartModal. Name the controller; the
 * Kinds follow.
 *
 * THE BUILDER DECLARES THE FIELDS. Each label, help line and placeholder is the Controller Builder's
 * `spec.start.fields` entry of that name; what a value MEANS stays code (controllerChart.ts
 * validateStartController), as ADR 0001 says.
 *
 * THE DOCUMENT ARRIVES THREE WAYS — pasted, uploaded, or read once from a URL — and in each case it is
 * the same text, read by T7's parser as it is typed. A document that does not read says why in one
 * sentence, with its line. One over what a draft can hold beside its chart asks for the paths this
 * controller serves and is trimmed to them (T7's trimOas: their components and security schemes kept).
 *
 * THE DERIVED FACTS ARE SHOWN BEFORE START: what the document is, the group every Kind is served in,
 * and the CompositionDefinition the controller registers as. A Kind's group and name are CEL-immutable
 * once published, so they are read before the name is committed, not discovered after.
 *
 * THE ANSWER IS THE PROVIDER'S. Start emits the files on the chart-start bus as a controller draft; a
 * refusal (a draft is already open, the tree is over the cap) stays here, where it can be acted on.
 */
import { Alert, Button, Checkbox, Form, Input, Modal, Radio, Space, Upload } from 'antd'
import { useId, useMemo, useState } from 'react'

import type { StartField } from '../../builders/builderSpec'
import { startFieldTexts } from '../../builders/builderText'
import type { DraftRenderResultDetail } from '../../components/Agentiko/previewDraftRender'
import { dismissButtonProps } from '../../components/DismissButton'
import { useTranslation } from '../../i18n'
import styles from '../BlueprintBuilder/BlueprintBuilder.module.css'

import { SPEC_BUDGET_BYTES } from './controllerChart'
import {
  readSpec, readSpecUrl, servedAsDiagnosticForStart, serverRewriteDiagnostic, SPEC_TEXT_MAX_BYTES, startController, validateStartController,
  type StartControllerField, type StartControllerInput,
} from './controllerStart'
import { renderDiagnostic } from './diagnostic'
import { trimOas } from './oasImport'

type Source = 'paste' | 'upload' | 'url'

const kibOf = (bytes: number): number => Math.max(1, Math.ceil(bytes / 1024))

export const StartControllerModal = ({ fields, onCancel, onStart, open, pending, refusal }: {
  /** The Builder's declared start fields — labels, help and placeholders by name. */
  fields: readonly StartField[]
  onCancel: () => void
  onStart: (files: Record<string, string>) => void
  open: boolean
  pending: boolean
  refusal: DraftRenderResultDetail | null
}) => {
  const { t } = useTranslation()
  const kib = (bytes: number): string => t('app.controller.start.kib', { kib: kibOf(bytes) })
  const [input, setInput] = useState<StartControllerInput>({ apiGroup: '', baseUrl: '', name: '', paths: null, spec: '' })
  const [source, setSource] = useState<Source>('paste')
  const [url, setUrl] = useState('')
  const [reading, setReading] = useState<{ busy: boolean; problem: string | null; from: string | null }>({ busy: false, from: null, problem: null })
  const [submitted, setSubmitted] = useState(false)
  const ids = { apiGroup: useId(), baseUrl: useId(), name: useId(), paths: useId(), spec: useId(), url: useId() }

  const field = (name: string): StartField | undefined => {
    const declared = fields.find((entry) => entry.name === name)
    return declared && startFieldTexts(declared)
  }
  const label = (name: string, fallback: string): string => field(name)?.label ?? fallback

  const spec = useMemo(() => readSpec(input.spec, input.baseUrl), [input.spec, input.baseUrl])
  // Parsed once per text or base URL — never again per keystroke in another field.
  const problems = useMemo(() => validateStartController(input, spec), [input, spec])
  const problemFor = (key: StartControllerField): string | undefined => {
    const typed = key === 'paths' ? input.spec.trim() !== '' : String(input[key] ?? '').trim() !== ''
    const found = submitted || typed ? problems.find((problem) => problem.field === key)?.message : undefined
    return found ? renderDiagnostic(found) : undefined
  }
  const set = (key: 'name' | 'apiGroup' | 'baseUrl') => (event: React.ChangeEvent<HTMLInputElement>) =>
    setInput((current) => ({ ...current, [key]: event.target.value }))
  const setSpec = (text: string, from: string | null) => {
    setInput((current) => ({ ...current, paths: null, spec: text }))
    setReading({ busy: false, from, problem: null })
  }

  const readUrl = async () => {
    const target = url.trim()
    if (!/^https?:\/\//.test(target)) {
      setReading({ busy: false, from: null, problem: t('app.controller.start.url-problem') })
      return
    }
    setReading({ busy: true, from: null, problem: null })
    const answer = await readSpecUrl(target)
    if ('text' in answer) {
      setSpec(answer.text, target)
    } else {
      setReading({ busy: false, from: null, problem: renderDiagnostic(answer.problem) })
    }
  }

  const submit = () => {
    setSubmitted(true)
    const result = startController(input, spec)
    if (result.ok) {
      onStart(result.files)
    }
  }

  const name = input.name.trim()
  const group = input.apiGroup.trim()
  const paths = spec.oas ? Object.keys((spec.oas.doc.paths ?? {})) : []
  const trimmed = spec.oas && input.paths ? trimOas(spec.oas.doc, input.paths, spec.oas.format) : null
  const specProblem = problemFor('spec') ?? reading.problem ?? undefined
  const specHelp = specProblem ?? (reading.from ? t('app.controller.start.read-from', { from: reading.from }) : field('spec')?.help)
  const rewrite = spec.oas ? serverRewriteDiagnostic(spec.oas.doc, input.baseUrl) : null
  const rewritten = rewrite ? renderDiagnostic(rewrite) : null

  return (
    <Modal cancelButtonProps={dismissButtonProps}
      cancelText={t('app.common.action.cancel')}
      confirmLoading={pending}
      okText={t('app.blueprint.start.ok')}
      onCancel={onCancel}
      onOk={submit}
      open={open}
      title={(
        <div className={styles.modalHeading}>
          <span className={styles.eyebrow}>{t('app.controller.empty.start')}</span>
          <span className={styles.modalTitle}>{t('app.controller.start.title')}</span>
        </div>
      )}
      width={640}
    >
      <Form layout='vertical'>
        <Form.Item
          help={problemFor('name') ?? field('name')?.help}
          htmlFor={ids.name}
          label={label('name', t('app.controller.start.name'))}
          required
          validateStatus={problemFor('name') ? 'error' : undefined}
        >
          <Input
            aria-invalid={problemFor('name') ? true : undefined}
            aria-required
            className={styles.mono}
            id={ids.name}
            onChange={set('name')}
            placeholder={field('name')?.placeholder}
            value={input.name}
          />
        </Form.Item>
        <Form.Item
          help={problemFor('apiGroup') ?? field('apiGroup')?.help}
          htmlFor={ids.apiGroup}
          label={label('apiGroup', t('app.controller.start.api-group'))}
          required
          validateStatus={problemFor('apiGroup') ? 'error' : undefined}
        >
          <Input
            aria-invalid={problemFor('apiGroup') ? true : undefined}
            aria-required
            className={styles.mono}
            id={ids.apiGroup}
            onChange={set('apiGroup')}
            placeholder={field('apiGroup')?.placeholder}
            value={input.apiGroup}
          />
        </Form.Item>
        <Form.Item
          help={specHelp}
          htmlFor={ids.spec}
          label={label('spec', t('app.controller.start.spec'))}
          required
          validateStatus={specProblem ? 'error' : undefined}
        >
          <Space orientation='vertical' style={{ width: '100%' }}>
            <Radio.Group
              aria-label={t('app.controller.start.source-aria')}
              onChange={(event) => setSource(event.target.value as Source)}
              optionType='button'
              options={[{ label: t('app.controller.start.paste'), value: 'paste' }, { label: t('app.controller.start.upload'), value: 'upload' }, { label: t('app.controller.start.url'), value: 'url' }]}
              size='small'
              value={source}
            />
            {source === 'paste' ? (
              <Input.TextArea
                aria-invalid={specProblem ? true : undefined}
                aria-required
                className={styles.mono}
                id={ids.spec}
                onChange={(event) => setSpec(event.target.value, null)}
                placeholder={t('app.controller.start.paste-placeholder')}
                rows={6}
                value={input.spec}
              />
            ) : null}
            {source === 'upload' ? (
              <Upload
                accept='.json,.yaml,.yml'
                beforeUpload={(file) => {
                  if (file.size > SPEC_TEXT_MAX_BYTES) {
                    setReading({ busy: false, from: null, problem: t('app.controller.start.too-big', { limit: SPEC_TEXT_MAX_BYTES / 1024 / 1024, mib: Math.ceil(file.size / 1024 / 1024), name: file.name }) })
                    return false
                  }
                  void file.text().then((text) => setSpec(text, file.name))
                  return false
                }}
                maxCount={1}
                showUploadList={false}
              >
                <Button id={ids.spec}>{t('app.controller.start.choose-file')}</Button>
              </Upload>
            ) : null}
            {source === 'url' ? (
              <Space.Compact style={{ width: '100%' }}>
                <Input
                  aria-label={t('app.controller.start.url-aria')}
                  className={styles.mono}
                  id={ids.spec}
                  onChange={(event) => setUrl(event.target.value)}
                  onPressEnter={() => { void readUrl() }}
                  placeholder={t('app.controller.start.url-placeholder')}
                  value={url}
                />
                <Button loading={reading.busy} onClick={() => { void readUrl() }}>{t('app.controller.start.read')}</Button>
              </Space.Compact>
            ) : null}
          </Space>
        </Form.Item>
        {spec.oas && (spec.overBudget || input.paths) ? (
          <Form.Item
            help={problemFor('paths') ?? (trimmed ? t('app.controller.start.trimmed', { budget: kib(SPEC_BUDGET_BYTES), count: input.paths?.length ?? 0, size: kib(trimmed.bytes) }) : undefined)}
            label={<span id={ids.paths}>{t('app.controller.start.paths')}</span>}
            required
            validateStatus={problemFor('paths') ? 'error' : undefined}
          >
            <Checkbox.Group
              aria-labelledby={ids.paths}
              onChange={(values) => setInput((current) => ({ ...current, paths: values.map(String) }))}
              options={paths.map((path) => ({ label: <span className={styles.mono}>{path}</span>, value: path }))}
              value={input.paths ?? []}
            />
          </Form.Item>
        ) : null}
        <Form.Item
          help={problemFor('baseUrl') ?? field('baseUrl')?.help}
          htmlFor={ids.baseUrl}
          label={label('baseUrl', t('app.controller.start.base-url'))}
          required
          validateStatus={problemFor('baseUrl') ? 'error' : undefined}
        >
          <Input
            aria-invalid={problemFor('baseUrl') ? true : undefined}
            aria-required
            className={styles.mono}
            id={ids.baseUrl}
            onChange={set('baseUrl')}
            placeholder={field('baseUrl')?.placeholder}
            value={input.baseUrl}
          />
        </Form.Item>
      </Form>
      {rewritten ? <Alert showIcon title={rewritten} type='info' /> : null}
      <div className={styles.derivedList}>
        <span className={styles.eyebrow}>{t('app.blueprint.start.derived')}</span>
        <div className={styles.derived}>
          <span className={styles.derivedLabel}>{t('app.controller.kind.spec')}</span>
          <span className={styles.derivedValue} data-testid='derived-spec'>
            {spec.oas
              ? t('app.controller.start.derived-spec', { operations: spec.oas.summary.operations, paths: spec.oas.summary.paths, schemes: spec.oas.summary.securitySchemes.length, size: kib(spec.bytes), title: spec.oas.summary.title || t('app.controller.kind.untitled'), version: spec.oas.summary.version })
              : '—'}
          </span>
        </div>
        <div className={styles.derived}>
          <span className={styles.derivedLabel}>{t('app.controller.start.kinds-served')}</span>
          <span className={styles.derivedValue} data-testid='derived-group'>{group ? renderDiagnostic(servedAsDiagnosticForStart(group, spec.oas?.doc ?? null)) : '—'}</span>
        </div>
        <div className={styles.derived}>
          <span className={styles.derivedLabel}>{t('app.blueprint.start.registered-as')}</span>
          <span className={styles.derivedValue} data-testid='derived-registration'>{name ? t('app.controller.start.registration', { name }) : '—'}</span>
        </div>
      </div>
      {refusal ? (
        <Alert
          description={refusal.problems?.length ? <ul>{refusal.problems.map((line) => <li key={line}>{line}</li>)}</ul> : undefined}
          showIcon
          title={refusal.message ?? t('app.controller.start.not-started')}
          type='error'
        />
      ) : (
        <p className={styles.infoNote}>
          {t('app.controller.start.saved-note')}
        </p>
      )}
    </Modal>
  )
}

export default StartControllerModal
