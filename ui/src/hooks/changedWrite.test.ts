import { describe, expect, it } from 'vitest'

import { conflictsWith, diffWrite, pointerOf, sameValue } from './changedWrite'

const AT = ['spec']

describe('diffWrite: only what the person changed', () => {
  it('a changed field is one test of what the form opened with, then one add', () => {
    const { ops } = diffWrite({ replicas: 3, title: 'a' }, { replicas: 5, title: 'a' }, AT)
    expect(ops).toEqual([
      { op: 'test', path: '/spec/replicas', value: 3 },
      { op: 'add', path: '/spec/replicas', value: 5 },
    ])
  })

  it('nothing changed (also typed and typed back) is no operation at all', () => {
    expect(diffWrite({ hosts: ['a'], replicas: 3 }, { hosts: ['a'], replicas: 3 }, AT).ops).toEqual([])
    expect(diffWrite({ replicas: 3 }, { replicas: '3' }, AT).ops).toEqual([])
  })

  it('a field the person did not touch is neither tested nor written, so another person\'s change to it survives', () => {
    const { ops } = diffWrite({ replicas: 3, title: 'a' }, { replicas: 3, title: 'b' }, AT)
    expect(ops.map((op) => op.path)).toEqual(['/spec/title', '/spec/title'])
  })

  it('objects are walked into, so one label is one change, not the whole map', () => {
    const { ops } = diffWrite({ labels: { env: 'prod', tier: 'web' } }, { labels: { env: 'dev', tier: 'web' } }, AT)
    expect(ops).toEqual([
      { op: 'test', path: '/spec/labels/env', value: 'prod' },
      { op: 'add', path: '/spec/labels/env', value: 'dev' },
    ])
  })

  it('a list is compared whole: one test of the old list and one add of the new', () => {
    const { ops } = diffWrite({ hosts: ['a.x'] }, { hosts: ['a.x', 'b.x'] }, AT)
    expect(ops).toEqual([
      { op: 'test', path: '/spec/hosts', value: ['a.x'] },
      { op: 'add', path: '/spec/hosts', value: ['a.x', 'b.x'] },
    ])
  })

  it('a field the object did not have is tested absent (null) and added; its absent parent is the one added, whole', () => {
    expect(diffWrite({ title: 'a' }, { size: 2, title: 'a' }, AT).ops).toEqual([
      { op: 'test', path: '/spec/size', value: null },
      { op: 'add', path: '/spec/size', value: 2 },
    ])
    expect(diffWrite({ title: 'a' }, { limits: { cpu: 1, mem: 2 }, title: 'a' }, AT).ops).toEqual([
      { op: 'test', path: '/spec/limits', value: null },
      { op: 'add', path: '/spec/limits', value: { cpu: 1, mem: 2 } },
    ])
  })

  it('a field set to null is tested and removed; a field absent from what the form holds is left alone', () => {
    expect(diffWrite({ note: 'x', title: 'a' }, { note: null, title: 'a' }, AT).ops).toEqual([
      { op: 'test', path: '/spec/note', value: 'x' },
      { op: 'remove', path: '/spec/note' },
    ])
    expect(diffWrite({ note: 'x', title: 'a' }, { title: 'a' }, AT).ops).toEqual([])
  })

  it('a group whose fields were never filled in (undefined or empty inside) is no change and not an add of {}', () => {
    expect(diffWrite({ title: 'a' }, { limits: { cpu: undefined, memory: '' }, title: 'a' }, AT).ops).toEqual([])
    expect(diffWrite({ title: 'a' }, { limits: { cpu: undefined, memory: '5' }, title: 'a' }, AT).ops.map((each) => each.op)).toEqual(['test', 'add'])
  })

  it('an untouched empty field is no change, and the form\'s own bookkeeping keys are never sent', () => {
    expect(diffWrite({ title: 'a' }, { __owner: 'alice__x__y', extra: {}, note: '', tags: [], title: 'a' }, AT).ops).toEqual([])
  })

  it('names with "/" and "~" are escaped as ~1 and ~0', () => {
    const { ops } = diffWrite({ labels: { 'a/b~c': '1' } }, { labels: { 'a/b~c': '2' } }, AT)
    expect(ops[0].path).toBe('/spec/labels/a~1b~0c')
    expect(pointerOf(['a/b', 'c~d'])).toBe('/a~1b/c~0d')
  })

  it('a secret field that was typed is one add and no test; untouched or empty it is not there at all', () => {
    const secret = [['apiToken']]
    expect(diffWrite({ title: 'a' }, { apiToken: 'typed', title: 'a' }, AT, secret).ops).toEqual([{ op: 'add', path: '/spec/apiToken', value: 'typed' }])
    expect(diffWrite({ title: 'a' }, { apiToken: '', title: 'a' }, AT, secret).ops).toEqual([])
    expect(diffWrite({ title: 'a' }, { title: 'a' }, AT, secret).ops).toEqual([])
  })

  it('the confirmation lists only the changed values, in the shape of the object, a secret included (it is masked by its path)', () => {
    const { changed } = diffWrite({ replicas: 3, title: 'a' }, { replicas: 5, title: 'a' }, AT)
    expect(changed).toEqual({ spec: { replicas: 5 } })
  })

  it('the changes say which fields were tested and what they had', () => {
    const { changes } = diffWrite({ replicas: 3 }, { apiToken: 'x', replicas: 5 }, AT, [['apiToken']])
    expect(changes).toEqual([
      { at: ['spec', 'apiToken'], form: ['apiToken'], from: undefined, tested: false },
      { at: ['spec', 'replicas'], form: ['replicas'], from: 3, tested: true },
    ])
  })
})

describe('conflictsWith: a refused patch is somebody else\'s change only where a tested field differs now', () => {
  const { changes } = diffWrite({ replicas: 3, title: 'a' }, { replicas: 5, title: 'b' }, AT)
  it('names the tested fields that no longer hold what the form opened with', () => {
    expect(conflictsWith(changes, { spec: { replicas: 4, title: 'a' } }).map((change) => change.at)).toEqual([['spec', 'replicas']])
  })
  it('none differs: the refusal is something else', () => {
    expect(conflictsWith(changes, { spec: { replicas: 3, title: 'a' } })).toEqual([])
  })
  it('a field somebody removed counts as changed; one that was absent and still is does not', () => {
    expect(conflictsWith(changes, { spec: { title: 'a' } }).map((change) => change.at)).toEqual([['spec', 'replicas']])
    const absent = diffWrite({}, { size: 2 }, AT).changes
    expect(conflictsWith(absent, { spec: {} })).toEqual([])
    expect(conflictsWith(absent, { spec: { size: 9 } })).toHaveLength(1)
  })
  it('a secret is never a conflict', () => {
    const secret = diffWrite({}, { apiToken: 'x' }, AT, [['apiToken']]).changes
    expect(conflictsWith(secret, { spec: { apiToken: 'other' } })).toEqual([])
  })
})

describe('sameValue', () => {
  it('"5" and 5, nothing and nothing', () => {
    expect(sameValue('5', 5)).toBe(true)
    expect(sameValue(undefined, '')).toBe(true)
    expect(sameValue([], undefined)).toBe(true)
    expect(sameValue('a', 'b')).toBe(false)
    expect(sameValue(['a'], ['a', 'b'])).toBe(false)
  })
})
