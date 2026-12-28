import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { namesIn, renderModule, scanNames } from './staticIcons'

describe('static icons', () => {
  it('finds a name written fa-<name>, in a pair, and in a pair with a choice of two', () => {
    const found = namesIn(`icon: fa-gauge\n<X icon={['fas', open ? 'chevron-up' : 'chevron-down']} />\n['far', 'bell']`)
    expect([...found].sort()).toEqual(['bell', 'chevron-down', 'chevron-up', 'gauge'])
  })

  it('does not take a word that merely contains fa-', () => {
    expect([...namesIn('sofa-bed, lifa-x, "xfa-y"')]).toEqual([])
  })

  it('the committed list is the one the scan produces (run `npm run gen-static-icons`)', () => {
    const uiDir = join(import.meta.dirname, '..')
    const chartNames = readFileSync(join(uiDir, 'scripts', 'static-icons.charts.txt'), 'utf8').split('\n').map((line) => line.replace(/#.*/, '').trim())
      .filter(Boolean)
    const names = [...new Set([...scanNames([join(uiDir, 'src'), join(uiDir, '..', 'helm'), join(uiDir, '..', 'examples'), join(uiDir, '..', 'docs')]), ...chartNames])].sort()
    expect(readFileSync(join(uiDir, 'src', 'icons', 'staticIcons.generated.ts'), 'utf8')).toBe(renderModule(names, chartNames.length))
  })
})
