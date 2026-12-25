import { describe, expect, it } from 'vitest'

import { antdLocaleOf, packOf } from './locale'

/** Every string antd's Italian pack brings along, flattened to "path: text". */
const flatten = (value: unknown, path = ''): string[] => {
  if (typeof value === 'string') { return [`${path}: ${value}`] }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => flatten(child, path ? `${path}.${key}` : key))
  }
  return []
}

describe('antd Italian words', () => {
  it('says "(facoltativo)" for an optional field, our word, not antd\u2019s "(opzionale)"', () => {
    expect(antdLocaleOf('it').Form?.optional).toBe('(facoltativo)')
    expect(flatten(antdLocaleOf('it')).filter((line) => /opzional/i.test(line))).toEqual([])
  })

  it('takes the pack out of the module object the built program may hand over, so the override is not lost', () => {
    const pack = { Form: { optional: '(opzionale)' }, locale: 'it' }
    expect(packOf(pack)).toBe(pack)
    expect(packOf({ __esModule: true, default: pack })).toBe(pack)
  })

  it('leaves English as antd ships it', () => {
    expect(antdLocaleOf('en').Form?.optional).toBe('(optional)')
  })

  // antd words that contradict our word rules, listed for the lead and NOT changed here: this pins them,
  // so a change in antd's pack (or an override added later) shows up as a failure to read and decide.
  it('lists the antd words that contradict our word rules', () => {
    const lines = flatten(antdLocaleOf('it'))
    const has = (text: string) => lines.some((line) => line.endsWith(`: ${text}`))
    // ours: "Reimposta"
    expect(has('Reset')).toBe(true)
    // ours: "Nessun dato"
    expect(has('Senza dati')).toBe(true)
    expect(has('Senza filtri')).toBe(true)
    // collapse; ours: "Comprimi"
    expect(has('Crollo')).toBe(true)
    // placeholder; ours: "Seleziona"
    expect(has('Selezionare')).toBe(true)
    // formal; ours: no "si prega"
    expect(lines.some((line) => line.includes('Si prega di'))).toBe(true)
  })
})
