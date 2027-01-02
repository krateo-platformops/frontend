/**
 * A VISIBLE LABEL IS THE FIELD'S LABEL, in the app's own code (WCAG 1.3.1, 3.3.2).
 *
 * antd's `Form.Item label=…` draws a `<label>`, but ties it to the field only when it is told which one:
 * by `name` (antd then gives the child the matching id), or by `htmlFor` beside an `id` on the child.
 * With neither, the label is text near a field: a click on it does nothing, and a screen reader names the
 * field by its placeholder. axe passes that, because a placeholder counts as a name, so this reads the source.
 *
 * A `Form.Item` (under any local name: `Form.Item`, `AntdForm.Item`) with a `label` must have:
 *   - `name`; or
 *   - `htmlFor`, with something inside it that carries the same expression as its `id`; or
 *   - for a GROUP of fields (checkboxes, rows of inputs), a label element with an `id` that something
 *     inside it names with `aria-labelledby`.
 * An item that spreads its props is not judged: the source cannot say what they hold.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) { return walk(path) }
    return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [path] : []
  })

type Element = ts.JsxElement | ts.JsxSelfClosingElement
const isElement = (node: ts.Node): node is Element => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)
const opening = (node: Element) => (ts.isJsxElement(node) ? node.openingElement : node)
const attributesOf = (node: Element) => opening(node).attributes.properties

/** An attribute's value as written, braces off: `{ids.name}` and `ids.name` are the same expression. */
const valueOf = (node: Element, name: string): string | undefined => {
  const found = attributesOf(node).find((attribute): attribute is ts.JsxAttribute => ts.isJsxAttribute(attribute) && attribute.name.getText() === name)
  if (!found) { return undefined }
  const { initializer } = found
  return (initializer && ts.isJsxExpression(initializer) ? initializer.expression : initializer)?.getText() ?? ''
}

/** The values of `name` on every element under `node`, `node` itself left out. */
const valuesUnder = (node: ts.Node, name: string): string[] => {
  const out: string[] = []
  const visit = (child: ts.Node): void => {
    if (isElement(child)) {
      const value = valueOf(child, name)
      if (value) { out.push(value) }
    }
    ts.forEachChild(child, visit)
  }
  ts.forEachChild(node, visit)
  return out
}

const isLabelled = (item: Element): boolean => {
  if (attributesOf(item).some(ts.isJsxSpreadAttribute) || valueOf(item, 'name') !== undefined) { return true }
  // The ids of the fields, not of the label or the help: those are attributes of the item itself.
  const children: readonly ts.JsxChild[] = ts.isJsxElement(item) ? item.children : []
  const inside = (name: string) => children.flatMap((child) => [
    ...(isElement(child) && valueOf(child, name) ? [valueOf(child, name)!] : []),
    ...valuesUnder(child, name),
  ])
  const target = valueOf(item, 'htmlFor')
  if (target !== undefined) { return inside('id').includes(target) }
  const label = attributesOf(item).find((attribute) => attribute.name?.getText() === 'label')
  const groups = inside('aria-labelledby')
  return valuesUnder(label!, 'id').some((id) => groups.includes(id))
}

const scan = (file: string, text: string): { hits: string[]; labelled: number } => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const hits: string[] = []
  let labelled = 0
  const visit = (node: ts.Node): void => {
    if (isElement(node) && /(^|\.)\w*Form\.Item$/.test(opening(node).tagName.getText()) && valueOf(node, 'label') !== undefined) {
      labelled += 1
      if (!isLabelled(node)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart())
        hits.push(`${file}:${line + 1} label=${valueOf(node, 'label')} names no field`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { hits, labelled }
}

describe('a Form.Item label names its field', () => {
  it('every labelled Form.Item has a name, an htmlFor that finds its field, or a named group', () => {
    const results = walk(ROOT).map((path) => scan(path.slice(ROOT.length + 1), readFileSync(path, 'utf8')))
    expect(results.flatMap(({ hits }) => hits), 'give the field an id and the Form.Item the same htmlFor; a group gets aria-labelledby').toEqual([])
    // A check that finds nothing to judge is not a pass.
    expect(results.reduce((sum, { labelled }) => sum + labelled, 0)).toBeGreaterThan(20)
  })

  it('fires on the shapes it claims to see, and stays silent on the ones it should', () => {
    const fixture = `
      const a = <Form.Item label='Bare'><Input /></Form.Item>
      const b = <AntdForm.Item help='h' label={t('b')} required><Select /></AntdForm.Item>
      const c = <Form.Item htmlFor={ids.gone} label='Dead'><Input id={ids.other} /></Form.Item>
      const d = <Form.Item label={<span id={ids.group}>Paths</span>}><Checkbox.Group /></Form.Item>
      // silent from here down
      const e = <Form.Item label='Named' name='slug'><Input /></Form.Item>
      const f = <Form.Item htmlFor={ids.f} label='Tied'><Input id={ids.f} /></Form.Item>
      const g = <Form.Item htmlFor={ids.g} label='Deep'><Space>{on ? <Input id={ids.g} /> : null}</Space></Form.Item>
      const h = <Form.Item label={<span id={ids.h}>Paths</span>}><Checkbox.Group aria-labelledby={ids.h} /></Form.Item>
      const i = <Form.Item {...item} label='Spread'><Input /></Form.Item>
      const j = <Form.Item><Button /></Form.Item>
    `
    const { hits, labelled } = scan('fixture.tsx', fixture)
    expect(hits.map((hit) => hit.replace(/^fixture\.tsx:\d+ /, ''))).toEqual([
      "label='Bare' names no field",
      "label=t('b') names no field",
      "label='Dead' names no field",
      'label=<span id={ids.group}>Paths</span> names no field',
    ])
    expect(labelled).toBe(9)
  })
})
