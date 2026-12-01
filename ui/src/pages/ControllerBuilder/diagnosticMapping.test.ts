/**
 * The operation mapping's diagnostics against the English they replaced. The fixture
 * (__fixtures__/diagnostic-english.mapping.json) holds the WHOLE result — verbs, conflicts, unmapped,
 * candidates, suggestions, override errors, classifications, findby items — of 273 cases over the five
 * OpenAPI fixtures, captured from the sentence-building code BEFORE it was refactored. Each case is run
 * again and its diagnostics rendered; the structure must equal the capture, byte for byte. (A findby
 * item's schema is left out of both: it is the document's data, not a sentence.)
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { englishOf, renderDiagnostic } from './diagnostic'
import { parseOas } from './oasImport'
import { classifyOperation, findbyItemSchema, inferOperationMapping, successResponseSchema } from './operationMapping'
import { operationsInGroup } from './paletteModel'
import { pathShapeOf } from './pathShape'

const FILES = ['petstore-v3.openapi.json', 'aruba-like-dbaas.oas.yaml', 'aruba-like-kms.oas.yaml', 'github-kog-label.oas.yaml', 'github-kog-repository.oas.yaml']

const captured = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'diagnostic-english.mapping.json'), 'utf8')) as Record<string, unknown>

const withoutSchema = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) { return value }
  const { schema: _schema, ...rest } = value as Record<string, unknown>
  return rest
}

const cases = (): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  for (const file of FILES) {
    const read = parseOas(readFileSync(join(__dirname, '__fixtures__', file), 'utf8'))
    if (!read.ok) { throw new Error(file) }
    const [{ doc, operations }] = read.documents
    for (const group of new Set(operations.map((operation) => operation.group))) {
      const ops = operationsInGroup(operations, group)
      out[`${file}|${group}|plain`] = inferOperationMapping(doc, ops)
      out[`${file}|${group}|omit-findby`] = inferOperationMapping(doc, ops, [{ action: 'findby', omit: true }])
      out[`${file}|${group}|bad-override`] = inferOperationMapping(doc, ops, [{ action: 'update', method: 'PUT', path: '/nope' }])
      for (const itemsPath of ['data', '.links', 'zzz']) { out[`${file}|${group}|items-${itemsPath}`] = inferOperationMapping(doc, ops, [], itemsPath) }
      const noGet = ops.filter((operation) => !(operation.method === 'GET' && /\}$/.test(operation.path)))
      out[`${file}|${group}|no-get`] = inferOperationMapping(doc, noGet)
      out[`${file}|${group}|no-get-items`] = inferOperationMapping(doc, noGet, [], 'data')
      const shape = pathShapeOf(ops)
      for (const operation of ops) {
        for (const method of ['PATCH', 'DELETE', 'OPTIONS', 'POST', 'GET', 'PUT']) {
          out[`classify|${file}|${method} ${operation.path}`] = classifyOperation({ method, path: operation.path }, shape)
        }
      }
      for (const operation of ops.filter((entry) => entry.method === 'GET')) {
        const response = successResponseSchema(doc, operation.method, operation.path)
        for (const itemsPath of [undefined, 'data', '.links', 'x.y']) {
          out[`findby|${file}|${operation.path}|${itemsPath}`] = withoutSchema(findbyItemSchema(doc, response, itemsPath))
        }
        out[`findby|${file}|${operation.path}|null`] = withoutSchema(findbyItemSchema(doc, null))
      }
    }
  }
  return out
}

describe('the operation mapping renders the English it replaced', () => {
  const now = cases()
  it('covers every captured case, and nothing else', () => {
    expect(Object.keys(now).sort()).toEqual(Object.keys(captured).sort())
  })
  it.each(Object.keys(captured))('%s', (name) => {
    expect(englishOf(now[name])).toEqual(captured[name])
  })
  it('the viewer-language reading is the same words while English is the locale', () => {
    const [conflict] = (now[`${FILES[0]}|pet|plain`] as ReturnType<typeof inferOperationMapping>).conflicts
    expect(renderDiagnostic(conflict.sentence)).toBe('2 operations look like findby (GET /pet/findByStatus, GET /pet/findByTags) — choose one.')
  })
})
