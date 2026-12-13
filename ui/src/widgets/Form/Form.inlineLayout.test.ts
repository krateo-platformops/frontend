/**
 * An inline form is as wide as its fields, so the fields' wrapper must not be a size container there: a size
 * container takes no width from its content and collapses to 0 inside a content-sized parent, label and
 * control with it. jsdom lays nothing out, so this reads the module rules.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, 'Form.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const rule = (selector: string): string => css.split('}').map((block) => block.split('{')).find(([head]) => head?.trim() === selector)?.[1] ?? ''

describe('Form fields wrapper in an inline form', () => {
  it('is a size container for the other layouts, where the form has a width of its own', () => {
    expect(rule('.secFields')).toContain('container-type: inline-size')
  })

  it('is not one in an inline form', () => {
    expect(rule(':global(.ant-form-inline) .secFields')).toContain('container-type: normal')
  })
})

describe('Form message card', () => {
  it('takes the panel colour, so it follows the theme mode', () => {
    expect(rule('.message')).toContain('background-color: var(--panelbg-color)')
  })
})

describe('Form changed tag', () => {
  it('is not the bare primary on its own tint (3.89:1 in light)', () => {
    expect(rule('.changedTag')).not.toMatch(/\n\s*color: var\(--primary-color\)/)
    expect(rule('.changedTag')).toContain('color-mix(')
  })
})
