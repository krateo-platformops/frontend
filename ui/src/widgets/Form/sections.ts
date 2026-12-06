import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'

/** The synthetic section holding the root's ungrouped, non-object properties. */
export const GENERAL_SECTION = '__general__'

/** An object with declared properties: a section of the form (at the root) or a group (below it). */
export const isGroup = (node: JSONSchema4): boolean => node.type === 'object' && !!node.properties

export interface FormSection { id: string; label: string }

/**
 * The sections a schema form is navigated by, in the order it shows them: "Top-level values" (the
 * root's ungrouped properties) first, then one per top-level object. The form's section navigator
 * and the Review step both read this, so the Review keeps the sections and their order.
 * `hiddenGroups` are the groups a `displayingDependencies` entry hides right now.
 */
export const formSections = (properties: Record<string, JSONSchema4>, hide: readonly string[], hiddenGroups: readonly string[]): FormSection[] => {
  const shown = Object.keys(properties).filter((key) => !hide.includes(key) && !hiddenGroups.includes(key))
  const sections: FormSection[] = []
  if (Object.keys(properties).some((key) => !hide.includes(key) && !isGroup(properties[key]))) {
    sections.push({ id: GENERAL_SECTION, label: t('app.widgets.form.top-level') })
  }
  shown.filter((key) => isGroup(properties[key])).forEach((key) => {
    const groupTitle = properties[key].title
    sections.push({ id: key, label: typeof groupTitle === 'string' && groupTitle.trim() ? groupTitle : key })
  })
  return sections
}
