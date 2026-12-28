import { describe, expect, it } from 'vitest'

import * as blueprint from '../pages/BlueprintBuilder/blueprintSlots'
import * as controller from '../pages/ControllerBuilder/controllerSlots'
import * as page from '../pages/PageBuilder/pageSlots'

import { pluginNames, resolvePlugin } from './pluginRegistry'

// The registry names each slot without loading its code, so it repeats the slot's kind and frame. They must not drift.
const DECLARED = {
  canvas: { 'architecture-graph': blueprint.architectureGraphCanvas, 'page-grid': page.pageGridCanvas, 'restdef-graph': controller.restdefGraphCanvas },
  inspector: { node: blueprint.nodeInspector, 'object-tree': page.objectTreeInspector, 'restdef-mapping': controller.restdefMappingInspector },
  palette: { kinds: blueprint.kindsPalette, openapi: controller.openapiPalette, widgets: page.widgetsPalette },
}

describe('the slots the registry loads later', () => {
  it.each(['canvas', 'inspector', 'palette'] as const)('%s: every name is listed here, with the module\'s own kind and frame', (slot) => {
    const table: Record<string, { kind: string; frame?: string }> = DECLARED[slot]
    expect(pluginNames(slot)).toEqual(Object.keys(table).sort())
    for (const name of pluginNames(slot)) {
      const resolved = resolvePlugin(slot, name)
      expect(resolved.ok).toBe(true)
      if (!resolved.ok) { continue }
      const { frame, kind } = resolved.implementation as { kind: string; frame?: string }
      expect({ frame, kind }).toEqual({ frame: table[name].frame, kind: table[name].kind })
    }
  })
})
