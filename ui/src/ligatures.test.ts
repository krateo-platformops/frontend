import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

/** jsdom paints nothing, so the rule is read from the stylesheet the app loads. */
describe('no ligatures', () => {
  const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8')

  it('body turns them off, so code, identifiers and portals inherit it', () => {
    const body = css.match(/\nbody\s*\{([^{}]*)\}/)?.[1] ?? ''
    expect(body).toMatch(/font-variant-ligatures:\s*none;/)
  })
})
