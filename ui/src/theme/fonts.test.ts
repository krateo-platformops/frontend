/**
 * The portal loads its faces from its own bundle, never from a third party (src/theme/fonts.ts). These checks keep it so:
 * no stylesheet, page or source file names a font host, the app and the visual harness import the one font module, and
 * the module carries every face and weight the theme names.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const UI = join(__dirname, '..', '..')
const FONT_HOST = /fonts\.(googleapis|gstatic)\.com|use\.typekit\.net|fonts\.bunny\.net/

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (name === 'node_modules' || name.startsWith('dist')) { return [] }
    return statSync(path).isDirectory() ? walk(path) : [path]
  })

describe('fonts are bundled', () => {
  it('no stylesheet, page or source file loads a font from a third-party host', () => {
    const files = [join(UI, 'index.css'), join(UI, 'index.html'), ...walk(join(UI, 'src')), ...walk(join(UI, 'visual'))]
      .filter((file) => /\.(css|html|tsx?)$/.test(file) && !file.endsWith('fonts.test.ts'))
    const hits = files.filter((file) => FONT_HOST.test(readFileSync(file, 'utf8'))).map((file) => file.slice(UI.length + 1))
    expect(hits).toEqual([])
  })

  it('the app and the visual harness import the same font module', () => {
    expect(readFileSync(join(UI, 'src', 'App.tsx'), 'utf8')).toMatch(/^import '\.\/theme\/fonts'$/m)
    expect(readFileSync(join(UI, 'visual', 'main.tsx'), 'utf8')).toMatch(/^import '\.\.\/src\/theme\/fonts'$/m)
  })

  it('the module carries each face at the weights the app has always loaded', () => {
    const src = readFileSync(join(__dirname, 'fonts.ts'), 'utf8')
    const loaded = [...src.matchAll(/^import '@fontsource\/([a-z-]+)\/(\d{3})\.css'$/gm)].map((match) => `${match[1]} ${match[2]}`)
    expect(loaded).toEqual([
      'inter 400', 'inter 500', 'inter 600', 'inter 700', 'inter 800',
      'jetbrains-mono 400', 'jetbrains-mono 500', 'jetbrains-mono 600',
      'syne 400', 'syne 500', 'syne 600', 'syne 700', 'syne 800',
    ])
  })
})
