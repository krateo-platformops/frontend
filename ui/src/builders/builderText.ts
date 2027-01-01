/**
 * THE TEXTS A BUILDER CARRIES, in the person's language: its name, its start form and its guide.
 *
 * The sibling-key rule of the widgets (i18n/resolveKeys.ts) for the Builder CR: beside a text `foo` an optional `fooKey`
 * names a catalog message; `foo`, written in English, is shown when there is no key or the catalog does not know it.
 * So a Builder somebody else wrote reads as written, and no Builder is known here by name.
 *
 * Call these where the text is DRAWN, never where the Builder is read: the language can change while a builder is open.
 */
import { resolveMessage } from '../i18n/resolve'

import type { BuilderGuideSpec, BuilderSpec, StartField } from './builderSpec'

const text = (key: string | undefined, literal: string): string => (key ? resolveMessage(key, { literal, source: 'a Builder' }) : literal)

export const builderLabel = ({ label, labelKey }: Pick<BuilderSpec, 'label' | 'labelKey'>): string => text(labelKey, label)

export const startFieldTexts = (field: StartField): StartField => ({
  ...field,
  label: text(field.labelKey, field.label),
  ...(field.help !== undefined ? { help: text(field.helpKey, field.help) } : {}),
  ...(field.placeholder !== undefined ? { placeholder: text(field.placeholderKey, field.placeholder) } : {}),
})

export const guideTexts = (guide: BuilderGuideSpec): BuilderGuideSpec => ({
  steps: guide.steps.map(({ description, descriptionKey, icon, title, titleKey }) => ({
    description: text(descriptionKey, description),
    title: text(titleKey, title),
    ...(icon !== undefined ? { icon } : {}),
  })),
  title: text(guide.titleKey, guide.title),
})
