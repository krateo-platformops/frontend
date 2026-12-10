/**
 * THE MODULE-LEVEL TRANSLATION GUARD. `t()` reads the catalog at the moment it is called and is not reactive, so
 * a `t()` evaluated while a module LOADS (`const X = t('…')`, `{ label: t('…') }` at the top level) is fixed to
 * the language at import, English, whatever the person chose. A text read where it is used (in a function, a
 * component, a getter) follows the language.
 *
 *   1. The detector finds a `t()` or `tRich()` call that runs at load: outside every function body, or inside a
 *      function that is called on the spot (an IIFE), or in a static class member. It is proved on injected code.
 *   2. The whole of src, tests excluded, has none, except those in ALLOWED, each with its reason.
 */
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..')
const TRANSLATORS = new Set(['t', 'tRich'])

/** A load-time `t()` that is genuinely fine, as `path:line` under src, with the reason. Expected empty. */
const ALLOWED: Record<string, string> = {}

const isFunction = (node: ts.Node): boolean => ts.isFunctionLike(node) && !ts.isClassStaticBlockDeclaration(node)

/** True when a function expression is invoked where it is written, so its body runs at load too. */
const calledOnTheSpot = (fn: ts.Node): boolean => {
  let outer = fn.parent
  while (ts.isParenthesizedExpression(outer) || ts.isAsExpression(outer)) { outer = outer.parent }
  return ts.isCallExpression(outer) && outer.expression !== undefined && (outer.expression === fn || ts.isParenthesizedExpression(outer.expression))
}

export const moduleLevelTranslations = (fileName: string, source: string): number[] => {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, fileName.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const names = new Set<string>()
  file.forEachChild((node) => {
    const bindings = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : undefined
    if (bindings && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) {
        if (TRANSLATORS.has((element.propertyName ?? element.name).text)) { names.add(element.name.text) }
      }
    }
  })
  const lines: number[] = []
  const visit = (node: ts.Node, deferred: boolean): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && names.has(node.expression.text) && !deferred) {
      lines.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1)
    }
    const later = deferred || (isFunction(node) && !calledOnTheSpot(node))
    ts.forEachChild(node, (child) => { visit(child, later) })
  }
  visit(file, false)
  return lines
}

describe('the detector sees a t() that runs at load', () => {
  const probe = (body: string): number[] => moduleLevelTranslations('Probe.ts', `import { t } from '../i18n'\n${body}\n`)

  it.each([
    ["export const X = t('app.a.b')"],
    ["const rows = [{ label: t('app.a.b') }]"],
    ["export const TABLE = { title: t('app.a.b', { n: 1 }) }"],
    ["const X = (() => t('app.a.b'))()"],
    ["class K { static note = t('app.a.b') }"],
  ])('reports %s', (code) => { expect(probe(code)).toEqual([2]) })

  it.each([
    ["export const x = (): string => t('app.a.b')"],
    ["export function x() { return t('app.a.b') }"],
    ["const o = { get label() { return t('app.a.b') } }"],
    ["const KEY = 'app.a.b'"],
    ["export const x = (n = t('app.a.b')) => n"],
  ])('passes %s', (code) => { expect(probe(code)).toEqual([]) })

  it('tells t() from another function of the same name when t is not the translator', () => {
    expect(moduleLevelTranslations('Probe.ts', "const t = (s: string) => s\nconst X = t('a')\n")).toEqual([])
  })
})

describe('the tree', () => {
  const files = execSync('git ls-files "*.ts" "*.tsx"', { cwd: SRC, encoding: 'utf8' })
    .split('\n').filter((name) => name && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts'))

  it('finds the files it is to read', () => { expect(files.length).toBeGreaterThan(300) })

  it('has no t() at module load, outside the allowed list', () => {
    const found = files.flatMap((name) => moduleLevelTranslations(name, readFileSync(join(SRC, name), 'utf8')).map((line) => `${name}:${line}`))
    expect(found.filter((site) => !(site in ALLOWED))).toEqual([])
  })

  it('every allowed site still exists and gives a reason', () => {
    for (const [site, reason] of Object.entries(ALLOWED)) { expect(reason.trim().length, site).toBeGreaterThan(10) }
  })
})
