/**
 * `textareas[].maxRows`: a TextArea grows with its text, `rows` its smallest height and `maxRows` its largest (never under `rows`); with
 * none it shows all of its text. One with `fill` is not given this: it takes the height left in its drawer. The heights themselves are
 * the browser's (visual/formTextareaGrows.spec.ts); these pin what is handed to the TextArea.
 */
import type { JSONSchema4 } from 'json-schema'
import { isValidElement } from 'react'
import { describe, expect, it } from 'vitest'

import { applyFieldConfig } from './fieldConfig'
import { presentationControlFor } from './presentationControls'

const control = (textareas: Array<{ fill?: boolean; maxRows?: number; name: string; rows?: number }>) => {
  const schema = applyFieldConfig({ properties: { body: { type: 'string' } }, type: 'object' }, { textareas }) as JSONSchema4
  const element = presentationControlFor((schema.properties as Record<string, JSONSchema4>).body)
  if (!isValidElement(element)) { throw new Error('the field has no TextArea') }
  return element.props as { autoSize?: { maxRows?: number; minRows: number }; className?: string; rows?: number }
}

describe('textareas maxRows', () => {
  it('nothing new said: it grows from its rows with no limit', () => {
    expect(control([{ name: 'body' }]).autoSize).toEqual({ minRows: 3 })
    expect(control([{ name: 'body', rows: 6 }]).autoSize).toEqual({ minRows: 6 })
  })

  it('maxRows is its largest height, and never less than rows', () => {
    expect(control([{ maxRows: 10, name: 'body', rows: 4 }]).autoSize).toEqual({ maxRows: 10, minRows: 4 })
    expect(control([{ maxRows: 2, name: 'body', rows: 5 }]).autoSize).toEqual({ maxRows: 5, minRows: 5 })
  })

  it('rows stays on the box, so it is drawn rows high before anything is measured', () => {
    expect(control([{ name: 'body', rows: 6 }]).rows).toBe(6)
  })

  it('with fill it is not given a growth: the drawer decides its height', () => {
    const props = control([{ fill: true, maxRows: 8, name: 'body', rows: 6 }])
    expect(props.autoSize).toBeUndefined()
    expect(props.className).toMatch(/fill/i)
  })
})
