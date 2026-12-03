import { Button } from 'antd'
import { cloneDeep, set } from 'lodash'
import type { ReactNode } from 'react'

import { t } from '../i18n'

/** How long the success toast of an action that can be undone stays up: long enough to read it and decide. */
export const UNDO_TOAST_SECONDS = 10

/**
 * The Undo button of a success toast (`rest[].undo`). The notification closes itself on the press, so
 * one press is one undo; `onUndo` then sends the write that puts the old values back.
 */
export const undoButton = (label: string | undefined, onUndo: () => void): ReactNode => (
  <Button onClick={onUndo} size='small' type='link'>{label ?? t('app.hooks.undo.label')}</Button>
)

/**
 * What an undoable action adds to its success toast: the Undo button, how long to stay, and the key
 * the press closes it by. Nothing for an action with no `undo`.
 */
export const undoToastOptions = (action: { undo?: { label?: string; restore: ReadonlyArray<unknown> } }, key: string, onUndo: () => void): { actions?: ReactNode; duration?: number; key?: string } =>
  (action.undo ? { actions: undoButton(action.undo.label, onUndo), duration: UNDO_TOAST_SECONDS, key } : {})

/**
 * The payload of the undo: the action's own payload with each `restore` field put back, as literal
 * text. Never the action's `payloadToOverride`: those are built from a form's values, which a
 * button does not have, and an undo has no values to ask for, only the ones it is told.
 */
export const restoredPayload = (payload: Record<string, unknown> | undefined, restore: ReadonlyArray<{ name: string; value: string }>): Record<string, unknown> => {
  const out = cloneDeep(payload ?? {})
  restore.forEach(({ name, value }) => { set(out, name, value) })
  return out
}
