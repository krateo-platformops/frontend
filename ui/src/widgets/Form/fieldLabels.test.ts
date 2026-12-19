import { describe, expect, it, vi } from 'vitest'

import { buildChanges } from './changeModel'
import { createFieldLabelRegistry, labelForPath } from './fieldLabels'
import { buildReview } from './reviewModel'

describe('createFieldLabelRegistry', () => {
  it('returns a registered label by path, and tells the form on every change', () => {
    const onChange = vi.fn()
    const registry = createFieldLabelRegistry(onChange)
    const off = registry.register(['mode'], 'Mode')
    expect(registry.labelFor(['mode'])).toBe('Mode')
    expect(registry.labelFor(['other'])).toBeUndefined()
    expect(onChange).toHaveBeenCalledTimes(1)
    off()
    expect(registry.labelFor(['mode'])).toBeUndefined()
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('a re-registered label (language change) survives the old cleanup', () => {
    const registry = createFieldLabelRegistry()
    const offOld = registry.register(['mode'], 'Mode')
    registry.register(['mode'], 'Modalità')
    offOld()
    expect(registry.labelFor(['mode'])).toBe('Modalità')
  })

  it('keeps a dotted key as one segment, apart from a nested path', () => {
    const registry = createFieldLabelRegistry()
    registry.register(['token.colorPrimary'], 'Primary colour')
    expect(registry.labelFor(['token.colorPrimary'])).toBe('Primary colour')
    expect(registry.labelFor(['token', 'colorPrimary'])).toBeUndefined()
  })
})

describe('labelForPath', () => {
  const registry = createFieldLabelRegistry()
  registry.register(['mode'], 'Mode')
  it('prefers the schema title, then the registered label, then the humanized key', () => {
    expect(labelForPath(['mode'], 'mode', { title: 'Schema title' }, registry)).toBe('Schema title')
    expect(labelForPath(['mode'], 'mode', {}, registry)).toBe('Mode')
    expect(labelForPath(['max_connections'], 'max_connections', undefined, registry)).toBe('Max connections')
    expect(labelForPath(['token.colorPrimary'], 'token.colorPrimary', undefined, undefined)).toBe('Token color primary')
  })
})

describe('buildChanges / buildReview with registered labels', () => {
  const registry = createFieldLabelRegistry()
  registry.register(['mode'], 'Modalità')

  it('names a changed schemaless field by its registered label, else by the humanized key', () => {
    const model = buildChanges({ fieldLabels: registry, initial: { mode: 'a', 'token.colorPrimary': '#fff' }, values: { mode: 'b', 'token.colorPrimary': '#000' } })
    expect(model.rows.map((row) => row.field)).toEqual(['Modalità', 'Token color primary'])
  })

  it('names a Review row the same way', () => {
    const review = buildReview({ fieldLabels: registry, values: { mode: 'b', 'token.colorPrimary': '#000' } })
    const labels = review.groups.flatMap((group) => group.rows.map((row) => row.label))
    expect(labels).toContain('Modalità')
    expect(labels).toContain('Token color primary')
    expect(labels).not.toContain('mode')
  })
})
