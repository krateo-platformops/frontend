/**
 * THE CHART'S WIDGET CRDs ADMIT EVERY FIELD OF THE CANONICAL ACTION MAP.
 *
 * `src/schemas/actions.schema.json` is the one source of the action map (rest, navigate, openDrawer, openModal) and each widget's own schema copies it
 * verbatim. A field added only to the canonical file never reaches `generate-crds`, so the chart's CRD does not declare it and the apiserver (and
 * snowplow, which validates a widget against the CRD) prunes it silently: `extrasValues` on openDrawer / openModal was added that way (#1476) and
 * every Button in a chart lost it. Here the fields come from the canonical file and are looked for in every committed widget CRD that has an action
 * map, and a Button written the way a chart writes one is run through the CRD schema the way the apiserver prunes: what does not survive is named.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

type Node = Record<string, unknown>
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CRD_DIR = join(ROOT, 'helm/frontend-crds/templates')
const ACTION_KEYS = ['rest', 'navigate', 'openDrawer', 'openModal']

const isObject = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value)
const isActionMap = (node: unknown): node is Node => isObject(node) && isObject(node.properties) && ACTION_KEYS.some((key) => key in (node.properties as Node))
const actionMaps = (node: unknown, found: Node[] = []): Node[] => {
  if (isActionMap(node)) { found.push(node) }
  if (isObject(node) || Array.isArray(node)) {
    Object.values(node).forEach((child) => { actionMaps(child, found) })
  }
  return found
}
const itemProperties = (map: Node, type: string): Node => {
  const items = ((map.properties as Node)[type] as Node | undefined)?.items as Node | undefined
  return (items?.properties ?? {}) as Node
}

const [canonical] = actionMaps(JSON.parse(readFileSync(join(ROOT, 'ui/src/schemas/actions.schema.json'), 'utf8')) as Node)
const crds = readdirSync(CRD_DIR).filter((name) => name.endsWith('.crd.yaml')).map((name) => ({ crd: yaml.load(readFileSync(join(CRD_DIR, name), 'utf8')) as Node, file: name }))
const withMaps = crds.map(({ crd, file }) => ({ file, maps: actionMaps(crd) })).filter(({ maps }) => maps.length > 0)

/** What the apiserver keeps of `value` under a structural `schema`: the paths of the fields it would prune. */
const pruned = (schema: Node | undefined, value: unknown, path = ''): string[] => {
  if (!schema || schema['x-kubernetes-preserve-unknown-fields'] === true) { return [] }
  if (Array.isArray(value)) { return value.flatMap((item, i) => pruned(schema.items as Node | undefined, item, `${path}[${i}]`)) }
  if (!isObject(value)) { return [] }
  const properties = (schema.properties ?? {}) as Record<string, Node>
  const extra = isObject(schema.additionalProperties) ? schema.additionalProperties : undefined
  return Object.entries(value).flatMap(([key, child]) => {
    const declared = properties[key] ?? extra
    return declared ? pruned(declared, child, `${path}.${key}`) : [`${path}.${key}`]
  })
}

describe('the committed widget CRDs and the canonical action map', () => {
  it('finds the canonical map and the CRDs that carry one (so the checks below are not vacuous)', () => {
    expect(canonical).toBeDefined()
    expect(Object.keys(itemProperties(canonical, 'openDrawer'))).toContain('extrasValues')
    expect(withMaps.length).toBeGreaterThanOrEqual(6)
  })

  it.each(['openDrawer', 'openModal'])('every action map of every CRD declares every field of the canonical %s', (type) => {
    const wanted = Object.keys(itemProperties(canonical, type))
    const missing = withMaps.flatMap(({ file, maps }) => maps.flatMap((map) => wanted.filter((key) => !(key in itemProperties(map, type))).map((key) => `${file}: ${type}.${key}`)))
    expect(missing).toEqual([])
  })

  it('a Button written the way a chart writes it, with extrasValues on openDrawer and openModal, loses nothing to the CRD', () => {
    const button = crds.find(({ file }) => file === 'Button.crd.yaml')
    const [version] = (button?.crd.spec as Node).versions as Node[]
    const schema = (version.schema as Node).openAPIV3Schema as Node
    const widgetData = {
      actions: {
        openDrawer: [{ extrasValues: { name: 'orders', namespace: 'team-a' }, id: 'd', resourceRefId: 'r', type: 'openDrawer' }],
        openModal: [{ extrasValues: { name: 'orders' }, id: 'm', resourceRefId: 'r', type: 'openModal' }],
      },
      label: 'Open',
    }
    expect(pruned(schema, { spec: { widgetData } })).toEqual([])
  })

  it('CONTROL: the same walk does name a field the CRD does not declare', () => {
    const button = crds.find(({ file }) => file === 'Button.crd.yaml')
    const schema = (((button?.crd.spec as Node).versions as Node[])[0].schema as Node).openAPIV3Schema as Node
    const widgetData = { actions: { openDrawer: [{ id: 'd', notAField: 1, resourceRefId: 'r', type: 'openDrawer' }] }, label: 'Open' }
    expect(pruned(schema, { spec: { widgetData } })).toEqual(['.spec.widgetData.actions.openDrawer[0].notAField'])
  })
})
