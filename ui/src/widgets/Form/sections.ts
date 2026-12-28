import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'

import { humanizeKey } from './humanize'

/** The synthetic section holding the root's ungrouped, non-object properties ("General"). */
export const GENERAL_SECTION = '__general__'

/** The synthetic section holding the root's name and namespace, first on every form that has them. */
export const LOCATION_SECTION = '__location__'

/**
 * The root keys that say what the thing is called, and where it lives. Besides the plain ones, the
 * portal's composition create form names them `__composition_name__` / `__composition_namespace__`,
 * fenced so they never collide with a blueprint's own `namespace`. The first of each that a form has
 * is the one shown, so the composition's own pair wins and a blueprint's `namespace` stays in its section.
 */
export const NAME_KEYS = ['__composition_name__', 'name'] as const
export const NAMESPACE_KEYS = ['__composition_namespace__', 'namespace'] as const

/** What the form creates or saves, said by its own name field (one of `NAME_KEYS`, or `metadata.name`). */
export const nameIn = (values: Record<string, unknown>): string | undefined => {
  const meta = values.metadata as { name?: unknown } | undefined
  const found = [...NAME_KEYS.map((key) => values[key]), meta?.name].find((candidate) => typeof candidate === 'string' && candidate.trim() !== '')
  return typeof found === 'string' ? found.trim() : undefined
}

/** An object with declared properties: a section of the form (at the root) or a group (below it). */
export const isGroup = (node: JSONSchema4): boolean => node.type === 'object' && !!node.properties

/**
 * An object with a required field of its own that, being optional itself, owes it only once it holds a
 * value: the group a "Required if you use this group" tag belongs to. `required` names only fields
 * the object declares.
 */
export const hasConditionalRequired = (node: JSONSchema4): boolean =>
  isGroup(node) && Array.isArray(node.required) && node.required.some((key) => !!node.properties?.[key])

export interface FormSection { id: string; label: string }

/**
 * WHEN THE FORM IS FRAMED (a section menu on the left, each section a card) AND WHEN IT IS COMPACT. One rule, for every form, by what the
 * frame buys: a menu is for finding your way in a long form, and each card costs a heading, a hint and its padding. A form of four fields
 * (name, namespace, owner, replicas) in two cards with a menu is a screen of empty space around four inputs. So:
 *   - from `FRAME_FROM_SECTIONS` sections on, it is framed whatever its size;
 *   - with two sections, only when it holds more than `FRAME_TWO_SECTIONS_ABOVE` fields in all;
 *   - otherwise compact: no frame, no menu, the name and the namespace first, the optional settings folded.
 * The fields counted are the ones the schema declares (a list is one), those a condition may hide included, so the layout does not
 * jump while a person types.
 */
export const FRAME_FROM_SECTIONS = 3
export const FRAME_TWO_SECTIONS_ABOVE = 8

/** Whether a form with this many sections and visible fields gets the frame and the section menu. */
export const isFramed = (sectionCount: number, fieldCount: number): boolean =>
  sectionCount >= FRAME_FROM_SECTIONS || (sectionCount === 2 && fieldCount > FRAME_TWO_SECTIONS_ABOVE)

/**
 * What the first section says about itself. It is "Name and location" only when the form has a
 * namespace to place the thing in; a form with just a name is "Name", and its hint talks about the
 * name alone, so the heading never promises a field the form does not have.
 */
export const locationText = (location: readonly string[]): { label: string; hint: string } =>
  (location.includes('name') && !location.includes('namespace')
    ? { hint: t('app.widgets.form.name-section-hint'), label: t('app.widgets.form.name-section') }
    : { hint: t('app.widgets.form.location-hint'), label: t('app.widgets.form.location') })

/** The root's name and namespace fields that are shown, in order: what "Name and location" holds. */
export const locationKeys = (properties: Record<string, JSONSchema4>, hide: readonly string[]): string[] => {
  const shown = (key: string) => !!properties[key] && !isGroup(properties[key]) && !hide.includes(key)
  return [NAME_KEYS.find(shown), NAMESPACE_KEYS.find(shown)].filter((key): key is NonNullable<typeof key> => key !== undefined)
}

/**
 * The sections a schema form is shown in, in the order it shows them: "Name and location" (the root's
 * name and namespace) first, then "General" (the root's other ungrouped properties), then one per
 * top-level object, in schema order. A section the schema does not give rise to is not made up: no
 * name or namespace field, no "Name and location"; no loose field, no "General". The form's outline
 * and the Review step both read this, so the Review keeps the sections and their order.
 * `hiddenGroups` are the groups a `displayingDependencies` entry hides right now.
 */
export const formSections = (properties: Record<string, JSONSchema4>, hide: readonly string[], hiddenGroups: readonly string[]): FormSection[] => {
  const shown = Object.keys(properties).filter((key) => !hide.includes(key) && !hiddenGroups.includes(key))
  const location = locationKeys(properties, hide)
  const sections: FormSection[] = []
  if (location.length) {
    sections.push({ id: LOCATION_SECTION, label: locationText(location).label })
  }
  if (Object.keys(properties).some((key) => !hide.includes(key) && !isGroup(properties[key]) && !location.includes(key))) {
    sections.push({ id: GENERAL_SECTION, label: t('app.widgets.form.top-level') })
  }
  shown.filter((key) => isGroup(properties[key])).forEach((key) => {
    const groupTitle = properties[key].title
    sections.push({ id: key, label: typeof groupTitle === 'string' && groupTitle.trim() ? groupTitle : humanizeKey(key) })
  })
  return sections
}
