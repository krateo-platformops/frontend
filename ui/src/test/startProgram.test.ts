/**
 * WHAT EVERY PAGE DOWNLOADS FIRST. The start program is everything `index.tsx` reaches through static imports. The
 * widget schemas are needed only where widgets are authored (the Builders, loaded on their own), so neither the
 * module generated from them nor a widget schema file may be reachable that way.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..')
const ENDINGS = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx']

/** The specifiers a module loads with itself: `import` and `export … from`, not `import()` and nothing type-only. */
const staticImports = (file: string): string[] => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false)
  return source.statements.flatMap((statement) => {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause
      const named = clause?.namedBindings
      const typesOnly = clause?.isTypeOnly
        || (!!clause && !clause.name && !!named && ts.isNamedImports(named) && named.elements.every((element) => element.isTypeOnly))
      return typesOnly ? [] : [(statement.moduleSpecifier as ts.StringLiteral).text]
    }
    if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && !statement.isTypeOnly) {
      return [(statement.moduleSpecifier as ts.StringLiteral).text]
    }
    return []
  })
}

const startModules = (): string[] => {
  const seen = new Set<string>([join(SRC, 'index.tsx')])
  for (const file of seen) {
    if (!/\.[jt]sx?$/.test(file)) {
      continue
    }
    for (const specifier of staticImports(file).filter((name) => name.startsWith('.'))) {
      const base = resolve(dirname(file), specifier.split('?')[0])
      const found = ENDINGS.map((ending) => `${base}${ending}`).find((path) => existsSync(path) && statSync(path).isFile())
      if (!found) {
        throw new Error(`cannot resolve ${specifier} from ${relative(SRC, file)}`)
      }
      seen.add(found)
    }
  }
  return [...seen].map((file) => relative(SRC, file))
}

describe('the start program', () => {
  const modules = startModules()

  it('is followed far enough to reach the object tree', () => {
    expect(modules).toContain('pages/PageBuilder/objectTree.ts')
    expect(modules).toContain('pages/PageBuilder/widgetSlots.generated.ts')
  })

  it('holds neither the generated widget kinds nor a widget schema', () => {
    expect(modules.filter((file) => file.includes('widgetKinds.generated') || file.endsWith('.schema.json'))).toEqual([])
  })
})
