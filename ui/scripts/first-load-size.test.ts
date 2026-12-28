import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { budgetFrom, firstLoadFiles, measure, stableName, verdict } from './first-load-size'

const dist = (files: Record<string, string>, html: string): string => {
  const dir = mkdtempSync(join(tmpdir(), 'first-load-'))
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'index.html'), html)
  for (const [name, text] of Object.entries(files)) { writeFileSync(join(dir, 'assets', name), text) }

  return dir
}
const noise = (seed: string, length: number): string => Array.from({ length }, (_, index) => String.fromCharCode(33 + ((index * 7919 + seed.length * 31 + (index >> 3)) % 90))).join('')

describe('first load size', () => {
  it('a file is the same file from one build to the next, whatever its hash', () => {
    expect(stableName('index-B1x9_aQz.js')).toBe('index.js')
    expect(stableName('vendor-antd-BjXLQrX6.js')).toBe('vendor-antd.js')
    expect(stableName('index-DuGaSGAO.css')).toBe('index.css')
  })

  it('counts what index.html names and what those files import statically, and not what they import() later', () => {
    const dir = dist(
      {
        'index-AAAAAAAA.js': 'import{a}from"./vendor-BBBBBBBB.js";const lazy=()=>import("./lazy-CCCCCCCC.js");',
        'lazy-CCCCCCCC.js': noise('lazy', 5000),
        'style-DDDDDDDD.css': 'a{}',
        'vendor-BBBBBBBB.js': 'export const a=1;',
      },
      '<script type="module" src="/assets/index-AAAAAAAA.js"></script><link rel="stylesheet" href="/assets/style-DDDDDDDD.css">',
    )
    expect(firstLoadFiles(dir)).toEqual(['index-AAAAAAAA.js', 'style-DDDDDDDD.css', 'vendor-BBBBBBBB.js'])
  })

  it('passes inside the limit and fails over it, naming the file that grew and the file that is new', () => {
    const small = measure(dist({ 'index-AAAAAAAA.js': noise('a', 2000) }, '<script src="/assets/index-AAAAAAAA.js"></script>'))
    const budget = budgetFrom(small, '2026-12-25')
    expect(verdict(small, budget)).toBeUndefined()
    const bigger = measure(dist(
      { 'extra-EEEEEEEE.js': noise('extra', 3000), 'index-FFFFFFFF.js': `${noise('a', 2000)}${noise('b', 9000)}` },
      '<script src="/assets/index-FFFFFFFF.js"></script><script src="/assets/extra-EEEEEEEE.js"></script>',
    ))
    const message = verdict(bigger, budget) ?? ''
    expect(message).toContain('The first load is now')
    expect(message).toMatch(/index\.js: [0-9.]+ MB -> [0-9.]+ MB/)
    expect(message).toMatch(/extra\.js: new, /)
    expect(message).toContain('lazy import()')
  })

  it('a growth inside the 5 % margin does not fail', () => {
    const budget = budgetFrom({ files: { 'index.js': 1000 }, total: 1000 }, '2026-12-25')
    expect(verdict({ files: { 'index.js': 1049 }, total: 1049 }, budget)).toBeUndefined()
    expect(verdict({ files: { 'index.js': 1051 }, total: 1051 }, budget)).toBeDefined()
  })
})
