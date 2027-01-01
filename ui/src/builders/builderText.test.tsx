// @vitest-environment jsdom
/**
 * A Builder's own texts (name, start form, guide) in the person's language: each text of the three fixtures carries a
 * catalog key, the English entry is the text written beside it, and in Italian the guide and the start form are Italian.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import yaml from 'js-yaml'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import en from '../i18n/en.json'
import it_ from '../i18n/it.json'
import { setLocale } from '../i18n/locale'
import { StartControllerModal } from '../pages/ControllerBuilder/StartControllerModal'

import { parseBuilder, type BuilderSpec } from './builderSpec'
import { builderLabel, guideTexts, startFieldTexts } from './builderText'
import { BuilderGuide } from './host/BuilderGuide'

const ENGLISH = en as Record<string, string>
const ITALIAN = it_ as Record<string, string>

const specOf = (name: string): BuilderSpec => {
  const result = parseBuilder(yaml.load(readFileSync(join(__dirname, 'fixtures', `${name}.builder.yaml`), 'utf8')))
  if (!result.ok) { throw new Error(result.problems.join('; ')) }
  return result.builder.spec
}

/** What a person reads, as written: a placeholder of one word is an identifier or a URL, not a text. */
const written = (spec: BuilderSpec): string[] => [
  spec.label,
  ...spec.start.fields.flatMap((field) => [field.label, field.help, field.placeholder?.includes(' ') ? field.placeholder : undefined]),
  spec.guide?.title,
  ...(spec.guide?.steps ?? []).flatMap((step) => [step.title, step.description]),
].filter((text): text is string => text !== undefined)

const shown = (spec: BuilderSpec): string[] => {
  const guide = spec.guide && guideTexts(spec.guide)
  return written({
    ...spec,
    guide,
    label: builderLabel(spec),
    start: { ...spec.start, fields: spec.start.fields.map(startFieldTexts) },
  })
}

const keysOf = (spec: BuilderSpec): (string | undefined)[] => [
  spec.labelKey,
  ...spec.start.fields.flatMap((field) => [
    field.labelKey,
    ...(field.help !== undefined ? [field.helpKey] : []),
    ...(field.placeholder?.includes(' ') ? [field.placeholderKey] : []),
  ]),
  spec.guide?.titleKey,
  ...(spec.guide?.steps ?? []).flatMap((step) => [step.titleKey, step.descriptionKey]),
]

/** Whitespace and the typographic apostrophe apart: the same sentence. */
const plain = (text: string): string => text.replace(/’/g, "'")

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
})
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

describe.each(['portal-builder', 'blueprint-builder', 'controller-builder'])('the texts of %s', (name) => {
  const spec = specOf(name)

  it('each has a key that both catalogs know', () => {
    expect(keysOf(spec)).toHaveLength(written(spec).length)
    for (const key of keysOf(spec)) {
      expect(ENGLISH[key ?? ''], `en ${key}`).toBeTruthy()
      expect(ITALIAN[key ?? ''], `it ${key}`).toBeTruthy()
    }
  })

  it('reads in English as written', () => {
    expect(shown(spec).map(plain)).toEqual(written(spec).map(plain))
  })

  it('reads in Italian from the Italian catalog', async () => {
    await setLocale('it')
    expect(shown(spec).map(plain)).toEqual(keysOf(spec).map((key) => plain(ITALIAN[key ?? ''].replace(/'([<>])'/g, '$1'))))
    for (const step of guideTexts(spec.guide!).steps) { expect(spec.guide!.steps.map((each) => each.title)).not.toContain(step.title) }
  })
})

describe('a Builder somebody else wrote', () => {
  it('shows its text as written, with no key or with a key the catalog does not know', async () => {
    await setLocale('it')
    expect(builderLabel({ label: 'Pipeline Builder' })).toBe('Pipeline Builder')
    expect(builderLabel({ label: 'Pipeline Builder', labelKey: 'app.builder.pipeline.label' })).toBe('Pipeline Builder')
    expect(startFieldTexts({ help: 'One word.', label: 'Stage', labelKey: 'app.builder.pipeline.field-stage', name: 'stage', required: true }))
      .toEqual({ help: 'One word.', label: 'Stage', labelKey: 'app.builder.pipeline.field-stage', name: 'stage', required: true })
  })
})

describe('on an Italian page', () => {
  it('the guide is drawn in Italian', async () => {
    await setLocale('it')
    render(<BuilderGuide builderName='portal-builder' guide={specOf('portal-builder').guide} />)
    for (const key of ['app.builder.portal.guide-title', 'app.builder.portal.step-draft-title', 'app.builder.portal.step-publish-text']) {
      expect(screen.getByText(ITALIAN[key]), key).toBeTruthy()
    }
    expect(screen.queryByText('How a page gets built')).toBeNull()
  })

  it('the controller’s start form is drawn in Italian', async () => {
    await setLocale('it')
    render(<StartControllerModal fields={specOf('controller-builder').start.fields} onCancel={() => undefined} onStart={() => undefined} open pending={false} refusal={null} />)
    for (const key of ['app.builder.controller.field-name', 'app.builder.controller.field-name-help', 'app.builder.controller.field-spec-help', 'app.builder.controller.field-base-url-help']) {
      expect(screen.getByText(ITALIAN[key]), key).toBeTruthy()
    }
    expect(screen.queryByText('Lower-case, dashes. It becomes the chart, the repository and the CompositionDefinition name.')).toBeNull()
  })
})
