/* eslint-disable no-console */
import { readFile } from 'fs/promises'
import path from 'path'

import type { AnySchema } from 'ajv'
import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import { glob } from 'glob'

import type { JSONSchema } from '../src/utils/types'

const ajv = new Ajv({ allErrors: true, strict: false })
addFormats(ajv)

const files = await glob('**/*.schema.json', {
  ignore: ['node_modules/**'],
})

let hasErrors = false

const ACTION_TYPE_KEYS = ['rest', 'navigate', 'openDrawer', 'openModal']

// Stable, key-sorted JSON for structural comparison (ignores property ordering).
const stable = (value: unknown): string => {
  if (value === undefined) { return 'null' }
  if (Array.isArray(value)) { return `[${value.map(stable).join(',')}]` }
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable((value as Record<string, unknown>)[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

// The comparable core of an action-map schema node (title/description/$id ignored).
const actionMapCore = (node: Record<string, unknown>): string =>
  stable({ additionalProperties: node.additionalProperties, properties: node.properties, type: node.type })

// An action-map node is an object schema whose properties include action-type arrays
// (rest/navigate/openDrawer/openModal). Content-based, so it matches the map wherever
// it sits (widgetData.actions, widgetData.itemTemplate.actions) and never a same-named
// antd child slot (e.g. a Card footer `actions`, which is an array of resource refs).
const isActionMap = (node: unknown): node is Record<string, unknown> => {
  const props = (node as { properties?: unknown } | null)?.properties
  return Boolean(props && typeof props === 'object' && ACTION_TYPE_KEYS.some((key) => key in props))
}

const collectActionMaps = (node: unknown, acc: Record<string, unknown>[] = []): Record<string, unknown>[] => {
  if (!node || typeof node !== 'object') { return acc }
  if (isActionMap(node)) { acc.push(node) }
  for (const value of Object.values(node as Record<string, unknown>)) { collectActionMaps(value, acc) }
  return acc
}

// Single source of truth for the action-map shape; widgets must copy it verbatim.
const actionsFragment = JSON.parse(await readFile('src/schemas/actions.schema.json', 'utf-8')) as Record<string, unknown>
const canonicalActionMap = actionMapCore(actionsFragment)

// Single source of truth for the live-refresh watch shape; widgets copy it verbatim.
const watchFragment = JSON.parse(await readFile('src/schemas/watch.schema.json', 'utf-8')) as Record<string, unknown>
const canonicalWatch = stable({ items: watchFragment.items, type: watchFragment.type })

// Single source of truth for the CR colour vocabulary (frontend#805): every colour field that is an
// enum copies the fragment's enum verbatim, so a name valid on one widget is valid on all of them.
const colorFragment = JSON.parse(await readFile('src/schemas/color.schema.json', 'utf-8')) as Record<string, unknown>
const canonicalColor = stable({ enum: colorFragment.enum, type: colorFragment.type })

// Single source of truth for the two public-source fields every widget accepts; widgets copy them verbatim.
const publicSourceFragment = JSON.parse(await readFile('src/schemas/publicSource.schema.json', 'utf-8')) as { properties: Record<string, unknown> }

// Colour enums that are deliberately NOT the palette: Button `color` takes antd's own presets,
// paired with `variant` (documented in its schema). Keyed `<Kind>:<path>`.
const NOT_PALETTE_COLORS = new Set(['Button:widgetData.color'])

/** Every enum-typed property named like a colour (`color`, `iconColor`, `strokeColor`, …), by path. */
const collectColorEnums = (node: unknown, at: string, acc: [string, Record<string, unknown>][] = []): [string, Record<string, unknown>][] => {
  if (!node || typeof node !== 'object') { return acc }
  const { additionalProperties, items, properties } = node as { additionalProperties?: unknown; items?: unknown; properties?: Record<string, unknown> }
  for (const [key, child] of Object.entries(properties ?? {})) {
    const path = at ? `${at}.${key}` : key
    if (/color$/i.test(key) && Array.isArray((child as { enum?: unknown } | null)?.enum)) { acc.push([path, child as Record<string, unknown>]) }
    collectColorEnums(child, path, acc)
  }
  collectColorEnums(items, `${at}[]`, acc)
  collectColorEnums(additionalProperties, `${at}{}`, acc)
  return acc
}

// Validate all schemas in parallel
await Promise.all(
  files.map(async (file) => {
    try {
      const schemaText = await readFile(file, 'utf-8')
      const schema = JSON.parse(schemaText) as AnySchema

      ajv.compile(schema)

      if (file.startsWith('src/widgets/') && path.basename(file).endsWith('.schema.json')) {
        // Drift guard: every action-map a widget declares (widgetData.actions, or a
        // per-row widgetData.itemTemplate.actions) must copy the canonical fragment
        // verbatim — the single source of truth from which the WidgetActions type is
        // generated. This is what keeps the schema and the type from drifting as new
        // action-bearing widgets are added.
        for (const map of collectActionMaps((schema as JSONSchema).properties?.spec)) {
          if (actionMapCore(map) !== canonicalActionMap) {
            throw new Error(
              'widgetData.actions drifted from the canonical action map '
              + '(src/schemas/actions.schema.json). Re-sync it to the fragment verbatim.'
            )
          }
        }

        // Drift guard: a colour enum must copy the canonical colour vocabulary verbatim.
        const kind = path.basename(file).replace('.schema.json', '')
        const widgetData = (schema as JSONSchema).properties?.spec?.properties?.widgetData
        for (const [at, field] of collectColorEnums(widgetData, 'widgetData')) {
          if (!NOT_PALETTE_COLORS.has(`${kind}:${at}`) && stable({ enum: field.enum, type: field.type }) !== canonicalColor) {
            throw new Error(
              `${at} drifted from the canonical colour vocabulary (src/schemas/color.schema.json). `
              + 'Copy its type and enum verbatim.'
            )
          }
        }

        // Drift guard: a widget's widgetData.watch must copy the canonical watch fragment verbatim.
        const watchProp = (schema as JSONSchema).properties?.spec?.properties?.widgetData?.properties?.watch as Record<string, unknown> | undefined
        if (watchProp && stable({ items: watchProp.items, type: watchProp.type }) !== canonicalWatch) {
          throw new Error(
            'widgetData.watch drifted from the canonical watch fragment '
            + '(src/schemas/watch.schema.json). Re-sync it to the fragment verbatim.'
          )
        }

        // Drift guard: `publicSource` / `visibleWhenSource` on widgetData copy the canonical fragment verbatim.
        const dataProps = (schema as JSONSchema).properties?.spec?.properties?.widgetData?.properties as Record<string, unknown> | undefined
        for (const [name, canonical] of Object.entries(publicSourceFragment.properties)) {
          if (dataProps && stable(dataProps[name]) !== stable(canonical)) {
            throw new Error(`widgetData.${name} drifted from the canonical fragment (src/schemas/publicSource.schema.json). Copy it verbatim.`)
          }
        }
      }

      console.log(`✅ ${file} is a valid JSON Schema.`)
    } catch (err) {
      console.error(`❌ Error in ${file}:`)
      console.error(err instanceof Error ? err.message : err)
      hasErrors = true
    }
  })
)

if (hasErrors) {
  process.exit(1)
}
