// @vitest-environment node
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * WidgetStates is drawn by WidgetRenderer, so nothing WidgetStates imports may lead back to WidgetRenderer: a cycle
 * there deadlocks a test that mocks WidgetRenderer (the mock factory waits for the import that waits for the mock)
 * and can hand the app an undefined component depending on load order. It happened once, through RoutesContext
 * (which renders WidgetPage); the context object now lives in routesContextObject.ts, which imports no component.
 */
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]*)['"]|import\(\s*['"](\.[^'"]*)['"]\s*\)|import\s*['"](\.[^'"]*)['"]/gs

const resolveImport = (from: string, spec: string): string | undefined => {
  const base = resolve(dirname(from), spec)
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  )
}

const reach = (start: string): Map<string, string | undefined> => {
  const via = new Map<string, string | undefined>([[start, undefined]])
  const queue = [start]
  while (queue.length > 0) {
    const file = queue.shift() as string
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const spec = match[1] ?? match[2] ?? match[3]
      if (/\.(css|json|svg)$/.test(spec)) { continue }
      const target = resolveImport(file, spec)
      if (target && !via.has(target)) {
        via.set(target, file)
        queue.push(target)
      }
    }
  }
  return via
}

const chain = (via: Map<string, string | undefined>, end: string): string => {
  const steps: string[] = []
  for (let at: string | undefined = end; at; at = via.get(at)) { steps.push(relative(SRC, at)) }
  return steps.join(' <- ')
}

describe('WidgetStates import graph', () => {
  it('reaches no WidgetRenderer file', () => {
    const via = reach(join(SRC, 'components/WidgetStates/WidgetStates.tsx'))
    const hits = [...via.keys()].filter((file) => relative(SRC, file).startsWith('components/WidgetRenderer/'))
    expect(hits.map((hit) => chain(via, hit))).toEqual([])
  })

  it('also holds for the other files the way-out button uses', () => {
    for (const file of ['components/ErrorState/CopyDetailsButton.tsx', 'utils/supportDetails.ts', 'widgets/Form/cancelNavigation.ts']) {
      const via = reach(join(SRC, file))
      expect([...via.keys()].filter((member) => relative(SRC, member).startsWith('components/WidgetRenderer/')).map((hit) => chain(via, hit))).toEqual([])
    }
  })
})
