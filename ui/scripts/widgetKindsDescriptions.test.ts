import { describe, expect, it } from 'vitest'

import { WIDGET_KINDS } from '../src/pages/PageBuilder/widgetKinds.generated'
import alert from '../src/widgets/Alert/Alert.schema.json'

import { ALLOWED_RESOURCES_DESCRIPTION } from './containment'
import { LIMIT } from './shorten-descriptions'

/** The CRDs carry their descriptions cut short; the builder's widget kinds must carry them whole. */
describe('the descriptions in the builder’s widget kinds', () => {
  const of = (kind: string) => WIDGET_KINDS[kind].schema as { description?: string; properties: Record<string, { description?: string }> }

  it('are the schema file’s own, longer than what a CRD carries', () => {
    const full = alert.properties.spec.properties.widgetData.description
    expect(full.length).toBeGreaterThan(LIMIT)
    expect(of('Alert').description).toBe(full)
  })

  it('keep the whole text gen-crds writes on allowedResources', () => {
    expect(ALLOWED_RESOURCES_DESCRIPTION.length).toBeGreaterThan(LIMIT)
    expect(of('ButtonGroup').properties.allowedResources.description).toBe(ALLOWED_RESOURCES_DESCRIPTION)
  })
})
