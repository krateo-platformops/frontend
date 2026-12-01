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

/**
 * The other direction: a TEST that sets a converted function's raw result against English. A diagnostic
 * is `{ code, params }`, so `expect(askedOnCreateNotes(...)).toEqual(['petId is asked ...'])` fails — and
 * tsc cannot see it, `expect` being untyped. Any `expect(...)` on a converted function or field, set
 * against anything but an empty list, must read it through `englishOf(...)`. (This is the miss #870's
 * first CI run found in controllerPublishedBeforePinning.test.tsx, which the touched-suite run did not
 * include.)
 */
const CONVERTED_CALLS = 'askedOnCreateNotes|exclusionCandidates|pathParamsOutsideSpec|pathIdBindings'
const CONVERTED_FIELDS = 'conflicts|unmapped|identifierCandidates|statusFieldCandidates|fieldMappingSuggestions|overrideErrors|paramAliases|unconfirmed'
const RAW_READ = new RegExp(String.raw`expect\(\s*(?:(?:${CONVERTED_CALLS})\(.*\)|[\w.\[\]?!]*\.(?:${CONVERTED_FIELDS}))\s*\)\.(?:toEqual|toBe|toStrictEqual|toMatchObject)\((?!\[\]\))`)

/** Converted by stage 4 (start validation, spec reading, spec problem). A second pattern, so the first stays as it was. */
const MORE_CALLS = 'apiGroupProblem|baseUrlProblem|readSpecUrl|serverRewriteDiagnostic'
const MORE_FIELDS = 'specProblem|unreadable'
const RAW_READ_MORE = new RegExp(String.raw`expect\(\s*(?:(?:${MORE_CALLS})\(.*\)|[\w.\[\]?!]*\.(?:${MORE_FIELDS}))\s*\)\.(?:toEqual|toBe|toStrictEqual|toMatchObject|toMatch)\((?!\[\]\))`)
const readsRaw = (line: string): boolean => RAW_READ.test(line) || RAW_READ_MORE.test(line)

const tests = (dir: string): string[] => readdirSync(dir).flatMap((entry) => {
  const path = join(dir, entry)
  if (statSync(path).isDirectory()) { return entry === 'node_modules' ? [] : tests(path) }
  return /\.test\.tsx?$/.test(entry) ? [path] : []
})

describe('a test reads a diagnostic through englishOf', () => {
  it('the scan sees a raw read (control)', () => {
    expect(RAW_READ.test('expect(askedOnCreateNotes(kind, true, doc)).toEqual([SENTENCE])')).toBe(true)
    expect(RAW_READ.test("expect(mapping.unmapped).toEqual([{ key: 'x' }])")).toBe(true)
    expect(RAW_READ.test('expect(englishOf(askedOnCreateNotes(kind, true, doc))).toEqual([SENTENCE])')).toBe(false)
    expect(RAW_READ.test('expect(askedOnCreateNotes(kind, false, doc)).toEqual([])')).toBe(false)
  })

  it.each(tests(SRC).filter((path) => !path.endsWith('diagnosticTextGuard.test.ts')).map((path) => [path.slice(SRC.length + 1), path]))('%s', (_name, path) => {
    const found = readFileSync(path, 'utf8').split('\n').map((line, index) => ({ index: index + 1, line }))
      .filter(({ line }) => readsRaw(line))
    expect(found).toEqual([])
  })
})

/**
 * English prose in a prefix or substring test. `line.startsWith('security scheme ')` is a branch on words:
 * it works in English and silently stops working in the first translation (controllerPreviewNotices did
 * exactly this until stage 5a). A literal with a space between two words, handed to startsWith / endsWith /
 * includes, is the shape of it. Paths, keys and tokens have no such space.
 */
const PROSE_TEST = /\.(?:startsWith|endsWith|includes)\(\s*(['"`])[^'"`\n]*[A-Za-z]{2,} [^'"`\n]*\1/

describe('no code branches on English prose', () => {
  it('the scan sees a prose prefix (control)', () => {
    expect(PROSE_TEST.test("filter((line) => !line.startsWith('security scheme '))")).toBe(true)
    expect(PROSE_TEST.test("line.includes('no security scheme')")).toBe(true)
    expect(PROSE_TEST.test("field.startsWith('status.')")).toBe(false)
    expect(PROSE_TEST.test("path.includes('/pet/{petId}')")).toBe(false)
  })

  // The ControllerBuilder only: Agentiko holds prose protocols of its own (a chip label, a denial, a server's body) that this change does not own.
  it.each(sources(ROOTS[0]).map((path) => [path.slice(SRC.length + 1), path]))('%s', (_name, path) => {
    const found = readFileSync(path, 'utf8').split('\n').map((line, index) => ({ index: index + 1, line }))
      .filter(({ line }) => !line.trimStart().startsWith('//') && !line.trimStart().startsWith('*') && PROSE_TEST.test(line))
    expect(found).toEqual([])
  })
})
