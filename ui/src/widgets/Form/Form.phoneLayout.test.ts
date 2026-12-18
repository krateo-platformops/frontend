/**
 * At phone width (575px and under) the section navigator stacks above the fields (a sticky "Section 2 of 6" select) instead of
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

// The rail's rules are the CONTAINER's (a phone is one case of a narrow form: Form.railContainer.test.ts).
const railRules = (file: string) => {
  const css = readFileSync(join(__dirname, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const start = css.indexOf('@container rail (width < 580px)')
  expect(start).toBeGreaterThan(-1)
  const block = css.slice(start, css.indexOf('@media', start))
  return (selector: string) => [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((match) => match[1].split(',').map((part) => part.replace('@container rail (width < 580px)', '').trim()).includes(selector))
    .map((match) => match[2])
    .join('\n')
}

describe('phone layout', () => {
  const form = phoneRules('Form.module.css')
  const rail = railRules('Form.module.css')

  it('stacks the section navigator above the fields', () => {
    expect(rail('.sectioned')).toMatch(/flex-direction:\s*column;/)
  })

  it('swaps the rail for a sticky section select that no longer reserves 196px', () => {
    expect(rail('.secNav')).toMatch(/display:\s*none;/)
    const select = rail('.secPhone')
    expect(select).toMatch(/display:\s*block;/)
    expect(select).toMatch(/position:\s*sticky;/)
    expect(select).toMatch(/top:\s*0;/)
  })

  it('keeps the action bar\'s status on its own line over full-width buttons', () => {
    expect(form('.actionRow')).toMatch(/flex-wrap:\s*wrap;/)
    expect(form('.actionLeft')).toMatch(/flex-basis:\s*100%;/)
    expect(form('.actionRow > :global(.ant-space) button')).toMatch(/width:\s*100%;/)
  })

  it('wraps a Card header\'s extra under the title', () => {
    // The wrap holds at every width (a header whose title and extra do not fit wraps the extra, on a phone too), so its rule
    // is outside the phone block: read the stylesheet whole.
    const css = readFileSync(join(__dirname, '../Card/Card.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((match) => match[1].trim() === '.panel :global(.ant-card-head-wrapper)')
    expect(rule?.[2]).toMatch(/flex-wrap:\s*wrap;/)
  })
})
