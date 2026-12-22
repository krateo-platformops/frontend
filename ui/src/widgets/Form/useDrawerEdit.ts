import type { JSONSchema4 } from 'json-schema'
import { useEffect, useMemo, useState } from 'react'

import { t } from '../../i18n'
import type { SecretPath } from '../../utils/secretFields'
import type { DrawerData } from '../Drawer/DrawerContext'

import { buildChanges, type ChangeModel } from './changeModel'
import type { FieldLabelRegistry } from './fieldLabels'
import type { OptionRegistry } from './fieldOptions'

interface Input {
  fieldLabels: FieldLabelRegistry
  /** bumps when a composed field registers its label, so the memos recompute (see createFieldLabelRegistry) */
  fieldLabelsVersion: number
  hide: readonly string[] | undefined
  /** what the form opened with */
  initial: Record<string, unknown>
  insideDrawer: boolean
  optionLabels: OptionRegistry
  /** the values captured for the Review, while it shows */
  reviewValues: Record<string, unknown> | null
  reviewing: boolean
  schema: JSONSchema4 | undefined
  secretPaths: readonly SecretPath[]
  setDrawerData: (data: DrawerData) => void
  /** the live values of the registered fields; the initial ones stand in for a field not yet registered */
  values: Record<string, unknown> | undefined
}

/**
 * What a Form hosted by a drawer needs of it: the drawer is asked for a footer (the Form's actions go
 * there) and told in its header when the Review is showing; how many values differ from what the form
 * opened with, live and as the Review captured them (changeModel.ts); and whether a write is waiting for
 * its event, which locks the footer. Outside a drawer all of it is inert.
 */
export const useDrawerEdit = ({ fieldLabels, fieldLabelsVersion, hide, initial, insideDrawer, optionLabels, reviewValues, reviewing, schema, secretPaths, setDrawerData, values }: Input): {
  awaitingEvent: boolean
  liveChanges: ChangeModel | null
  reviewChanges: ChangeModel | null
  setAwaitingEvent: (waiting: boolean) => void
} => {
  const [awaitingEvent, setAwaitingEvent] = useState(false)
  const liveChanges = useMemo(
    () => (insideDrawer ? buildChanges({ fieldLabels, hide, initial, optionLabels, schema, secretPaths, values: { ...initial, ...values } }) : null),
    [insideDrawer, fieldLabels, fieldLabelsVersion, values, initial, hide, optionLabels, schema, secretPaths],
  )
  const reviewChanges = useMemo(
    () => (insideDrawer && reviewValues ? buildChanges({ fieldLabels, hide, initial, optionLabels, schema, secretPaths, values: { ...initial, ...reviewValues } }) : null),
    [insideDrawer, fieldLabels, fieldLabelsVersion, reviewValues, initial, hide, optionLabels, schema, secretPaths],
  )
  useEffect(() => {
    if (insideDrawer) { setDrawerData({ footer: true, tag: reviewing ? t('app.widgets.form.drawer-review') : undefined }) }
  }, [insideDrawer, reviewing, setDrawerData])

  return { awaitingEvent, liveChanges, reviewChanges, setAwaitingEvent }
}
