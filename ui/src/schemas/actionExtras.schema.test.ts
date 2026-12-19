/**
 * `onSuccessSetExtras` / `onErrorSetExtras` on every CRD that carries rest actions: at most 16 keys, and no key snowplow reserves
 * (`slice`, and `error`, the default errorKey: a read carrying one is refused with a 400). The apiserver enforces the rule
 * (x-kubernetes-validations); the frontend's own registry drops the same names (PageActionExtrasContext.test.tsx).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

const CRDS = join(__dirname, '..', '..', '..', 'helm', 'frontend-crds', 'templates')
const KINDS = ['Button', 'Card', 'Collapse', 'Form', 'Listy', 'Table']

type Node = { [key: string]: unknown }
const find = (node: unknown, name: string, found: Node[] = []): Node[] => {
  if (Array.isArray(node)) { node.forEach((item) => find(item, name, found)) }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === name && value && typeof value === 'object' && !Array.isArray(value)) { found.push(value as Node) }
      find(value, name, found)
    }
  }
  return found
}

describe.each(KINDS)('%s CRD', (kind) => {
  const crd = load(readFileSync(join(CRDS, `${kind}.crd.yaml`), 'utf8'))

  it.each(['onSuccessSetExtras', 'onErrorSetExtras'])('%s is bounded and refuses the reserved names', (field) => {
    const declarations = find(crd, field)
    expect(declarations.length, `${kind} has no ${field}`).toBeGreaterThan(0)
    for (const declaration of declarations) {
      expect(declaration.maxProperties).toBe(16)
      expect(declaration['x-kubernetes-validations']).toEqual([expect.objectContaining({ rule: "!('slice' in self || 'error' in self)" })])
    }
  })
})
