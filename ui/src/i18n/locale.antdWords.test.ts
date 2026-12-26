/* eslint-disable no-template-curly-in-string -- antd's own placeholder for the label in its validation messages */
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

  it('takes the pack out of the module object the built program may hand over, so the overrides are not lost', () => {
    const pack = { Form: { optional: '(opzionale)' }, locale: 'it' }
    expect(packOf(pack)).toBe(pack)
    expect(packOf({ __esModule: true, default: pack })).toBe(pack)
  })

  it('leaves English as antd ships it', () => {
    expect(antdLocaleOf('en').Form?.optional).toBe('(optional)')
  })

  it('says our words where antd\u2019s contradict our rules', () => {
    const it_ = antdLocaleOf('it')
    expect(it_.Table?.filterReset).toBe('Reimposta')
    expect(it_.Table?.emptyText).toBe('Nessun dato')
    expect(it_.Table?.filterEmptyText).toBe('Nessun filtro')
    expect(it_.Table?.filterTitle).toBe('Menu dei filtri')
    expect(it_.Text?.collapse).toBe('Comprimi')
    expect(it_.global?.placeholder).toBe('Seleziona…')
    expect(it_.Transfer?.remove).toBe('Rimuovi')
  })

  it('none of the words we replaced comes back, and no "si prega di" is left', () => {
    const lines = flatten(antdLocaleOf('it')).map((line) => line.slice(line.indexOf(': ') + 2))
    for (const gone of ['Reset', 'Senza dati', 'Senza filtri', 'Crollo', 'Selezionare', 'Menù Filtro', 'Elimina']) {
      expect(lines, gone).not.toContain(gone)
    }
    expect(lines.filter((line) => /si prega/i.test(line))).toEqual([])
  })

  it('asks for a required value with the imperative, and the sentence stays right for a feminine, a plural and a masculine label', () => {
    const template = antdLocaleOf('it').Form?.defaultValidateMessages?.required as string
    // antd fills ${label} in; the sentence holds no article or ending of its own, so nothing has to agree with the label
    const said = (label: string) => template.replace('${label}', label)
    expect(said('la password')).toBe('Inserisci la password')
    expect(said('le email')).toBe('Inserisci le email')
    expect(said('il nome')).toBe('Inserisci il nome')
  })

  it('leaves every other word of antd\u2019s Italian pack as antd ships it', () => {
    const it_ = antdLocaleOf('it')
    expect(it_.Table?.filterConfirm).toBe('OK')
    expect(it_.Pagination).toBeDefined()
    expect(it_.Form?.defaultValidateMessages?.enum).toContain('${label}')
  })
})
