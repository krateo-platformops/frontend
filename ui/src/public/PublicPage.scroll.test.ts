/**
 * A public page is its own scroll container. html, body and #root are `overflow: hidden`
 * (index.css; the signed-in shell scrolls its own content), so a public page that merely grew
 * past the screen was clipped and the wheel reached nothing below the fold (e2e/publicScroll.spec.ts
 * shows it in a browser). jsdom applies no stylesheet, so this reads the module's rule.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, 'PublicPage.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const page = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').match(/\.page\s*\{([^{}]*)\}/)?.[1] ?? ''

describe('the public page', () => {
  it('is as tall as the screen and scrolls inside it', () => {
    expect(page).toMatch(/height:\s*100dvh;/)
    expect(page).toMatch(/overflow-y:\s*auto;/)
  })

  it('no longer grows past the screen', () => {
    expect(page).not.toMatch(/min-height/)
  })
})
