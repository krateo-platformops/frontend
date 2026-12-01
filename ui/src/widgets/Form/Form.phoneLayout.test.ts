/**
 * At phone width (575px and under) the section navigator stacks above the fields instead of
 * sitting beside them — at 390px the 196px rail left the field column ~150px, so labels broke
 * mid-word and inputs shrank to ~50px. The Card header wraps its `extra` under the title.
 *
 * jsdom applies no stylesheet, so this reads the module rules inside the phone media block.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const phoneRules = (file: string) => {
  const css = readFileSync(join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const start = css.indexOf('@media (width <= 575px)')
  expect(start).toBeGreaterThan(-1)
  const block = css.slice(start)
  return (selector: string) => [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((match) => match[1].split(',').map((part) => part.replace('@media (width <= 575px)', '').trim()).includes(selector))
    .map((match) => match[2])
    .join('\n')
}

describe('phone layout', () => {
  const form = phoneRules('Form.module.css')

  it('stacks the section navigator above the fields', () => {
    expect(form('.sectioned')).toMatch(/flex-direction:\s*column;/)
  })

  it('turns the rail into a scrolling row that no longer reserves 196px', () => {
    const nav = form('.secNav')
    expect(nav).toMatch(/flex-direction:\s*row;/)
    expect(nav).toMatch(/overflow-x:\s*auto;/)
    expect(nav).toMatch(/flex:\s*0 0 auto;/)
    expect(nav).toMatch(/position:\s*static;/)
  })

  it('wraps a Card header\'s extra under the title', () => {
    const card = phoneRules('../Card/Card.module.css')
    expect(card('.panel:not(.hasExtraAction) :global(.ant-card-head-wrapper)')).toMatch(/flex-wrap:\s*wrap;/)
  })
})
