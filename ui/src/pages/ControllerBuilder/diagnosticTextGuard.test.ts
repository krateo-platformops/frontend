/**
 * No code reads a diagnostic's TEXT to decide anything. A branch on rendered words works in English
 * and silently breaks in the first translation (that is what KindInspector's `startsWith` filter did).
 * Callers branch on `diagnostic.code`. This scans the ControllerBuilder and the Agentiko sources for
 * a rendered diagnostic — or a field that holds one — that is compared, searched, matched or sliced.
 * A control line runs first: the scan must find a synthetic offender, or it cannot see.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..')
const ROOTS = [join(SRC, 'pages', 'ControllerBuilder'), join(SRC, 'components', 'Agentiko')]

const RENDERED = String.raw`(?:render(?:English|Diagnostic)\([^)]*\)|\.(?:sentence|reason|confirm)\b|\bproblem\b|\bnotice\b)`
const TEXT_TEST = String.raw`\s*(?:===|!==|==|!=)\s*['"\`]|\.(?:startsWith|endsWith|includes|indexOf|match|search|replace|slice|split|localeCompare)\(`
const OFFENDER = new RegExp(`${RENDERED}(?:${TEXT_TEST})`)
/** Agentiko has unrelated `.reason`s (voice, run steps); there only a rendered call counts. */
const RENDER_CALL = new RegExp(`render(?:English|Diagnostic)\\([^)]*\\)(?:${TEXT_TEST})`)

const offends = (path: string, line: string): boolean => (path.includes('/ControllerBuilder/') ? OFFENDER : RENDER_CALL).test(line)

const sources = (dir: string): string[] => readdirSync(dir).flatMap((entry) => {
  const path = join(dir, entry)
  if (statSync(path).isDirectory()) { return entry === '__fixtures__' || entry === '__snapshots__' ? [] : sources(path) }
  return /\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : []
})

describe('diagnostic text is never compared', () => {
  it('the scan sees a synthetic offender (control)', () => {
    expect(OFFENDER.test("lines.filter((line) => renderEnglish(line).startsWith('no security'))")).toBe(true)
    expect(OFFENDER.test("if (conflict.sentence === 'x') {")).toBe(true)
    expect(OFFENDER.test("lines.filter((line) => line.code !== 'security.skipped')")).toBe(false)
  })

  it.each(ROOTS.flatMap(sources).map((path) => [path.slice(SRC.length + 1), path]))('%s', (_name, path) => {
    const found = readFileSync(path, 'utf8').split('\n').map((line, index) => ({ index: index + 1, line }))
      .filter(({ line }) => !line.trimStart().startsWith('//') && !line.trimStart().startsWith('*') && offends(path, line))
    expect(found).toEqual([])
  })
})
