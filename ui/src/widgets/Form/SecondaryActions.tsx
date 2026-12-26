import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button, type FormInstance } from 'antd'
import type { JSONSchema4 } from 'json-schema'

import { usePageActionExtrasWriter } from '../../context/PageActionExtrasContext'
import type { useHandleAction } from '../../hooks/useHandleActions'
import type { ResourcesRefs, Widget } from '../../types/Widget'

import type { FieldPath } from './fieldDependencies'
import type { Form as WidgetType } from './Form.type'
import { convertDayjsToISOString } from './formDrafts'
import { submittedValues } from './hiddenFields'
import { missingHidden, type RootHidden, withRootHidden } from './rootHidden'
import { revealFailedField } from './scrollFailedField'

export type SecondaryAction = NonNullable<WidgetType['spec']['widgetData']['secondaryActions']>[number]

/**
 * The buttons of `secondaryActions`, drawn in the action bar beside the primary button. Each runs its action with the form's
 * current values (Form.tsx `runSecondary`): a plain `button`, so it does not submit the form. An entry that names no action is left out.
 */
export const secondaryActionsOf = (declared: readonly SecondaryAction[] | undefined, known: (id: string) => boolean): SecondaryAction[] =>
  (declared ?? []).filter(({ actionId }) => known(actionId))

export const SecondaryActionButtons = ({ busy, disabled, items, onRun }: {
  busy: boolean
  disabled?: boolean | undefined
  items: readonly SecondaryAction[]
  onRun: (actionId: string) => void
}) => (
  <>
    {items.map(({ actionId, icon, label }) => (
      <Button
        disabled={disabled}
        htmlType='button'
        icon={icon ? <FontAwesomeIcon icon={icon as IconProp} /> : undefined}
        key={actionId}
        loading={busy}
        onClick={() => { onRun(actionId) }}
        type='default'
      >
        {label || actionId}
      </Button>
    ))}
  </>
)

type HandleAction = ReturnType<typeof useHandleAction>['handleAction']

interface SecondaryParams {
  actions: ReadonlyArray<{ id: string; type: string }>
  /** what each button's click starts from: the last refusal and the last failure of the submit are dropped */
  attention: { failed: (names: FieldPath[]) => void }
  busy: boolean
  declared: readonly SecondaryAction[] | undefined
  deniedRefIds: string[] | undefined
  disabled: boolean | undefined
  form: FormInstance
  formId: string
  handleAction: HandleAction
  /** the page's hidden fields, which go with these values too (rootHidden.ts) */
  hidden: () => RootHidden
  jsonSchema: JSONSchema4 | undefined
  refuse: () => void
  refused: { clear: () => void }
  resourcesRefs: ResourcesRefs
  secretPaths: Parameters<HandleAction>[6]
  setFailedFields: (names: FieldPath[]) => void
  submitFailure: { clear: () => void }
  widget: Widget | undefined
}

/**
 * `secondaryActions`: each button runs its action with the form's current values, after the form's own validation, and
 * leaves the form open. What the answer means to the page is the action's `onSuccessSetExtras` / `onErrorSetExtras`.
 * Only a `rest` action can be run this way; an entry naming any other id is left out.
 */
export const secondaryActionButtons = ({ actions, attention, busy, declared, deniedRefIds, disabled, form, formId, handleAction, hidden, jsonSchema, refuse, refused, resourcesRefs, secretPaths, setFailedFields, submitFailure, widget }: SecondaryParams): React.ReactNode => {
  const items = secondaryActionsOf(declared, (id) => actions.some((candidate) => candidate.id === id && candidate.type === 'rest'))
  if (!items.length) { return undefined }
  const run = (actionId: string) => {
    refused.clear()
    submitFailure.clear()
    form.validateFields().then(
      (registered: Record<string, unknown>) => {
        const picked = (actions as Parameters<HandleAction>[0][]).find((candidate) => candidate.id === actionId)
        if (!picked) { return undefined }
        const values = withRootHidden(convertDayjsToISOString(submittedValues(registered, form.getFieldsValue(true) as Record<string, unknown>, jsonSchema, secretPaths)), hidden())
        const missing = missingHidden(picked, values, hidden())
        if (missing.length > 0) { return refuse() }
        return handleAction(picked, resourcesRefs, values, widget, undefined, deniedRefIds, secretPaths)
      },
      ({ errorFields }: { errorFields: Array<{ name: FieldPath }> }) => {
        setFailedFields(errorFields.map(({ name }) => name))
        attention.failed(errorFields.map(({ name }) => name))
        if (errorFields[0]) { revealFailedField(form, errorFields[0].name, formId) }
      },
    ).catch(() => undefined)
  }
  return <SecondaryActionButtons busy={busy} disabled={disabled} items={items} onRun={run} />
}

/** `clearExtrasOnEdit`: the call that drops those page extras, made when a value of the form is edited, so an answer about what was typed does not outlive it. */
export const useClearExtrasOnEdit = (keys: readonly string[] | undefined): (() => void) => {
  const { clear } = usePageActionExtrasWriter()
  return () => {
    if (keys?.length) { clear(keys) }
  }
}
