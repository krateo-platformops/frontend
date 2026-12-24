/**
 * NO CALL SAYS WHERE A NOTIFICATION APPEARS, AND NOTHING BYPASSES THE APP.
 *
 * `ToastHost` sets the placement once (top on a phone, bottom left elsewhere) on antd's `<App>`; a call that carries a `placement` of its own wins
 * over it (antd: `placement: config.placement ?? DEFAULT, ...restConfig`), and so does antd's static `notification` / `message`, which never
 * read the App's config. Either would put a toast back over a phone's controls. This reads the source and goes red on both:
 *   1. any object property `placement` inside the arguments of a call to success / error / warning / warn / info / open / loading (whatever the
 *      receiver is called: `ctx.notification`, `api`, an alias), however the object is built (a literal, either arm of a conditional);
 *   2. a `placement` property set to one of the four corner placements anywhere in the non-test source (a Tooltip's JSX attribute is not one);
 *   3. `notification` or `message` imported from 'antd' (the static API), aliased or not.
 * The controls below plant each form, and a clean one that must pass: a scan that finds nothing in the tree proves nothing unless it finds these.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const CALLS = new Set(['error', 'info', 'loading', 'open', 'success', 'warn', 'warning'])
const CORNERS = new Set(['bottomLeft', 'bottomRight', 'topLeft', 'topRight'])

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) { return entry.name === 'node_modules' ? [] : walk(path) }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : []
  })

const keyName = (name: ts.PropertyName | undefined): string => (name ? name.getText().replace(/^['"]|['"]$/g, '') : '')

const placementProps = (root: ts.Node): ts.PropertyAssignment[] => {
  const found: ts.PropertyAssignment[] = []
  const visit = (node: ts.Node) => {
    if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && keyName(node.name) === 'placement') {
      found.push(node as ts.PropertyAssignment)
    }
    ts.forEachChild(node, visit)
  }
  visit(root)
  return found
}

/** How many display calls (success / error / warning / warn / info / open / loading on any receiver) one source text makes: what the scan has looked at. */
export const countCalls = (file: string, text: string): number => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  let calls = 0
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && CALLS.has(node.expression.name.text)) { calls += 1 }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return calls
}

/** What is wrong in one source text: [line, what]. */
export const scanSource = (file: string, text: string): [number, string][] => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const bad: [number, string][] = []
  const at = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && CALLS.has(node.expression.name.text)) {
      for (const arg of node.arguments) {
        for (const prop of placementProps(arg)) { bad.push([at(prop), 'a notification call names its own placement']) }
      }
    }
    if (ts.isPropertyAssignment(node) && keyName(node.name) === 'placement' && ts.isStringLiteralLike(node.initializer) && CORNERS.has(node.initializer.text)) {
      bad.push([at(node), `placement '${node.initializer.text}' written in the source`])
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === 'antd') {
      const named = node.importClause?.namedBindings
      if (named && ts.isNamedImports(named)) {
        for (const el of named.elements) {
          const imported = (el.propertyName ?? el.name).text
          if (imported === 'notification' || imported === 'message') { bad.push([at(el), `antd's static ${imported} is imported`]) }
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return bad
}

describe('notification placement is set once, by ToastHost', () => {
  it('no source file names a placement for a notification or imports the static API', () => {
    const offenders = walk(ROOT).flatMap((file) => scanSource(file, readFileSync(file, 'utf8')).map(([line, what]) => `${file.slice(ROOT.length + 1)}:${line} ${what}`))
    expect(offenders).toEqual([])
  })

  it('the scan reads the whole tree: at least 70 display calls', () => {
    // 70 on 2026-12-24 (origin/main 4171b3284). A scan that reads nothing finds nothing wrong, so it must have SEEN the calls it judges.
    const calls = walk(ROOT).reduce((sum, file) => sum + countCalls(file, readFileSync(file, 'utf8')), 0)
    expect(calls).toBeGreaterThanOrEqual(70)
  })

  it('CONTROL: the count sees every receiver and ignores what is not a display call', () => {
    expect(countCalls('c.ts', 'notification.error(a); ctx.api.success(b); this.n.info(c); message?.warning(d); x.destroy(); y.errors(z); error(w)')).toBe(4)
  })

  it('CONTROL: the scan sees every form that would put a toast back over the controls, and passes the clean ones', () => {
    const planted: Record<string, string> = {
      'a corner anywhere': "const options = { placement: 'topRight' }",
      'a literal corner in a call': "notification.error({ message: 'a', placement: 'bottomLeft' })",
      'a quoted key': "const options = { 'placement': \"bottomRight\" }",
      'a variable placement in a call': "ctx.notification.open({ message: 'a', placement })",
      'either arm of a conditional': "notify.info(flag ? { message: 'a', placement: 'top' } : { message: 'b' })",
      'the static message, aliased': "import { message as toast } from 'antd'",
      'the static notification': "import { Button, notification } from 'antd'",
      'top in a call, whatever the receiver': "ctx.api.success({ message: 'a', placement: 'top' })",
    }
    for (const [what, code] of Object.entries(planted)) {
      expect(scanSource('planted.ts', code).length, what).toBeGreaterThan(0)
    }
    const clean: Record<string, string> = {
      'a Tooltip attribute': "const a = <Tooltip placement='right' title='t' />",
      'a call with no placement': "notification.error({ description: 'x', message: 'y' })",
      'a message that is only a field': "const text = response.message ?? 'x'",
      'graph ports (top and bottom are not corners, and no call)': "const PORTS = [{ placement: 'top' }, { placement: 'bottom' }]",
      'the App import': "import { App, Button } from 'antd'",
    }
    for (const [what, code] of Object.entries(clean)) {
      expect(scanSource('clean.tsx', code), what).toEqual([])
    }
  })
})
