import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { glob } from 'glob'
import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

import { TRANSLATABLE_FIELD_NAMES } from '../src/i18n/translatableFields.generated'

import { keyNameOf, markTranslatable, paramsNameOf, paramsSchemaOf, renderFieldNamesModule, shadowedFields, siblingSchemaOf, stringProperties, syncTranslationKeys, translatableFields } from './i18n-schema'

const UI = join(__dirname, '..')

const SCHEMA = `{
  "type": "object",
  "properties": {
    "spec": {
      "type": "object",
      "properties": {
        "widgetData": {
          "type": "object",
          "properties": {
            "title": {
              "x-krateo-translatable": true,
              "type": "string",
              "description": "a title \\u2014 with an escape"
            },
            "subtitle": {
              "type": "string",
              "description": "unmarked: a string that is not translatable"
            },
            "items": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "label": {
                    "x-krateo-translatable": true,
                    "type": "string"
                  },
                  "path": { "type": "string" }
                }
              }
            }
          }
        }
      }
    }
  }
}
`

interface SchemaNode { items?: SchemaNode; properties?: Record<string, SchemaNode> }

const propertiesOf = (text: string, ...path: string[]): Record<string, unknown> => {
  let node = JSON.parse(text) as SchemaNode
  for (const step of path) { node = (step === '[]' ? node.items : node.properties?.[step]) ?? {} }
  return node.properties ?? {}
}

describe('syncTranslationKeys', () => {
  const result = syncTranslationKeys(SCHEMA)

  it('adds `<field>Key` for exactly the marked fields, at every depth', () => {
    expect(result.problems).toEqual([])
    expect(result.added.sort()).toEqual(['.spec.widgetData.items.items.label', '.spec.widgetData.title'])
    const data = propertiesOf(result.text, 'spec', 'widgetData')
    expect(Object.keys(data).sort()).toEqual(['items', 'subtitle', 'title', 'titleKey', 'titleParams'])
    expect(data.titleKey).toEqual(siblingSchemaOf('title'))
    expect(data.titleParams).toEqual(paramsSchemaOf('title'))
    expect(Object.keys(propertiesOf(result.text, 'spec', 'widgetData', 'items', '[]')).sort()).toEqual(['label', 'labelKey', 'labelParams', 'path'])
  })

  it('does not add a key beside a string that is not marked', () => {
    expect(result.text).not.toContain('subtitleKey')
    expect(result.text).not.toContain('subtitleParams')
    expect(result.text).not.toContain('pathKey')
  })

  it('declares the key optional: it is never added to `required`', () => {
    expect(syncTranslationKeys(SCHEMA.replace('"type": "object",\n          "properties": {\n            "title"', '"type": "object",\n          "required": ["title"],\n          "properties": {\n            "title"')).text).toContain('"required": ["title"]')
  })

  it('changes nothing else in the file, including escaped non-ASCII', () => {
    const before = SCHEMA.split('\n')
    const after = result.text.split('\n')
    expect(before.every((line) => after.includes(line))).toBe(true)
    expect(result.text).toContain('\\u2014')
  })

  it('is idempotent: a second run adds nothing', () => {
    const again = syncTranslationKeys(result.text)
    expect(again.added).toEqual([])
    expect(again.text).toBe(result.text)
  })

  it('refuses a marked field that is not a string, rather than generating a key for it', () => {
    const bad = SCHEMA.replace('"x-krateo-translatable": true,\n              "type": "string",\n              "description": "a title', '"x-krateo-translatable": true,\n              "type": "integer",\n              "description": "a title')
    expect(syncTranslationKeys(bad).problems.join()).toMatch(/not "string"/)
  })

  it('adds a missing `<field>Params` beside a `<field>Key` that already exists', () => {
    const keyOnly = SCHEMA.replace('"subtitle": {', `${JSON.stringify('titleKey')}: ${JSON.stringify(siblingSchemaOf('title'))},\n            "subtitle": {`)
    const out = syncTranslationKeys(keyOnly)
    expect(out.problems).toEqual([])
    expect(Object.keys(propertiesOf(out.text, 'spec', 'widgetData')).sort()).toEqual(['items', 'subtitle', 'title', 'titleKey', 'titleParams'])
  })

  it('refuses a `<field>Params` that already exists and is not the generated one', () => {
    const clash = SCHEMA.replace('"subtitle": {', `${JSON.stringify(paramsNameOf('title'))}: { "type": "string" },\n            "subtitle": {`)
    expect(syncTranslationKeys(clash).problems.join()).toMatch(/titleParams. already exists/)
  })

  it('refuses a `<field>Key` that already exists and is not the generated one', () => {
    const clash = SCHEMA.replace('"subtitle": {', '"titleKey": { "type": "string", "description": "mine" },\n            "subtitle": {')
    expect(syncTranslationKeys(clash).problems.join()).toMatch(/already exists/)
  })
})

describe('markTranslatable and the field listing', () => {
  it('marks by path and lists what is marked', () => {
    const marked = markTranslatable(SCHEMA.replace('"x-krateo-translatable": true,\n              "type": "string",\n              "description": "unmarked', 'x'), new Set(['.spec.widgetData.subtitle']))
    expect(translatableFields(marked.text)).toContain('.spec.widgetData.subtitle')
    expect(stringProperties(SCHEMA)).toContain('.spec.widgetData.subtitle')
  })

  it('renders the names module sorted and without duplicates', () => {
    expect(renderFieldNamesModule(['b', 'a', 'b'])).toContain("[\n  'a',\n  'b',\n]")
  })
})

describe('the real widget schemas', async () => {
  const files = [
    ...(await glob('src/widgets/**/*.schema.json', { absolute: true, cwd: UI })),
    join(UI, 'src/schemas/actions.schema.json'),
  ].sort()
  const texts = new Map(files.map((file) => [file, readFileSync(file, 'utf8')]))

  it('has schemas to check, and fields marked in them', () => {
    expect(files.length).toBeGreaterThan(40)
    expect([...texts.values()].flatMap((text) => translatableFields(text)).length).toBeGreaterThan(100)
  })

  it('every marked field has its generated sibling (`npm run sync-translation-keys` writes it)', () => {
    const missing = [...texts].flatMap(([file, text]) => syncTranslationKeys(text).added.map((field) => `${file}${field}`))
    expect(missing).toEqual([])
  })

  it('the generated siblings are EXACTLY the marked fields: a key beside an unmarked field is not generated', () => {
    for (const [file, text] of texts) {
      const marked = new Set(translatableFields(text))
      const generated = new Set<string>()
      const walk = (node: unknown, path: string) => {
        if (!node || typeof node !== 'object') { return }
        const props = (node as { properties?: Record<string, unknown> }).properties
        if (props && typeof props === 'object') {
          for (const [name, value] of Object.entries(props)) {
            const stem = name.slice(0, -3)
            const sibling = value as { description?: string; type?: string }
            if (name.endsWith('Key') && sibling.type === 'string' && sibling.description === siblingSchemaOf(stem).description) { generated.add(`${path}.${stem}`) }
          }
        }
        for (const [name, value] of Object.entries(node)) { walk(value, name === 'properties' ? path : `${path}.${name}`) }
      }
      walk(JSON.parse(text), '')
      // Compare names only: paths differ in how they spell `properties` between the two walkers.
      const names = (set: Set<string>) => [...set].map((entry) => entry.slice(entry.lastIndexOf('.') + 1)).sort()
      expect(names(generated), file).toEqual(names(marked))
    }
  })

  it('no real `*Key` field sits beside a text field that is not translatable', () => {
    expect([...texts].flatMap(([file, text]) => shadowedFields(text).map((field) => `${file}${field}`))).toEqual([])
  })

  it('the names module the resolver reads is exactly the marked names', () => {
    const names = new Set([...texts.values()].flatMap((text) => translatableFields(text).map((field) => field.slice(field.lastIndexOf('.') + 1))))
    expect([...TRANSLATABLE_FIELD_NAMES]).toEqual([...names].sort())
  })

  it('does not mark what is text-shaped but not text: paths into data, ids, URL values, data cells', () => {
    const listy = translatableFields(texts.get(join(UI, 'src/widgets/List/Listy.schema.json'))!)
    expect(listy.some((field) => field.endsWith('.itemTemplate.primaryText'))).toBe(false)
    const select = translatableFields(texts.get(join(UI, 'src/widgets/Select/Select.schema.json'))!)
    expect(select.some((field) => field.endsWith('options.items.value'))).toBe(false)
    expect(select.some((field) => field.endsWith('options.items.label'))).toBe(true)
    const layout = translatableFields(texts.get(join(UI, 'src/widgets/Layout/Layout.schema.json'))!)
    expect(layout).toEqual([])
  })

  it('every marked field is declared by the CRD that ships, as an optional string', async () => {
    const crds = await glob('helm/frontend-crds/templates/*.crd.yaml', { absolute: true, cwd: join(UI, '..') })
    const byKind = new Map<string, unknown>()
    for (const file of crds) {
      const doc = yaml.load(readFileSync(file, 'utf8')) as { spec: { names: { kind: string }; versions: Array<{ schema: { openAPIV3Schema: SchemaNode } }> } }
      byKind.set(doc.spec.names.kind, doc.spec.versions[0].schema.openAPIV3Schema.properties?.spec?.properties?.widgetData)
    }
    const offenders: string[] = []
    for (const [file, text] of texts) {
      if (!file.includes('/widgets/')) { continue }
      const kind = (JSON.parse(text) as { properties: { kind: { default: string } } }).properties.kind.default
      const widgetData = byKind.get(kind)
      const names = new Set(translatableFields(text).map((field) => field.slice(field.lastIndexOf('.') + 1)))
      const crdText = JSON.stringify(widgetData)
      for (const name of names) {
        if (!crdText.includes(`"${keyNameOf(name)}":{`)) { offenders.push(`${kind}.${keyNameOf(name)}`) }
      }
      expect(crdText, kind).not.toContain('x-krateo-translatable')
    }
    expect(offenders).toEqual([])
  })
})
