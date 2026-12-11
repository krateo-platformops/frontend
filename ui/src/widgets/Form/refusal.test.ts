import { describe, expect, it } from 'vitest'

import { fieldPathOf, interpret, readableMessage } from './refusal'

describe('fieldPathOf: the apiserver\'s dotted path as a form path', () => {
  it.each([
    ['spec.replicas', ['replicas']],
    ['spec.networking.hostname', ['networking', 'hostname']],
    ['spec.ports[0].port', ['ports', 0, 'port']],
    ['spec.a[1][2].b', ['a', 1, 2, 'b']],
    ['metadata.name', ['name']],
    ['metadata.namespace', ['namespace']],
  ])('%s', (field, path) => { expect(fieldPathOf(field)).toEqual(path) })

  it.each(['', 'spec', 'spec.', 'metadata.labels', 'metadata.labels[a]', 'status.phase', 'replicas', 'spec.a[x]', 'spec.a[0'])(
    'owns no form field: %j', (field) => { expect(fieldPathOf(field)).toBeNull() })
})

describe('readableMessage', () => {
  it.each([
    ['FieldValueRequired', 'Required value', 'Required'],
    ['FieldValueRequired', 'Required value: a name is needed', 'Required'],
    ['FieldValueInvalid', 'Invalid value: 70000: must be between 1 and 65535', 'Must be between 1 and 65535'],
    ['FieldValueInvalid', 'Invalid value: "a:b": must not contain a colon', 'Must not contain a colon'],
    ['FieldValueInvalid', 'Invalid value: "say \\"hi\\"": must be lowercase', 'Must be lowercase'],
    ['FieldValueNotSupported', 'Unsupported value: "x": supported values: "a", "b"', 'Must be one of: a, b'],
    ['FieldValueTooLong', 'Too long: may not be more than 63 bytes', 'Too long: may not be more than 63 bytes'],
    ['FieldValueDuplicate', 'Duplicate value: "x"', 'Duplicate value: "x"'],
    ['FieldValueInvalid', 'something the apiserver phrased differently', 'something the apiserver phrased differently'],
  ])('%s: %s', (reason, message, expected) => { expect(readableMessage({ message, reason })).toBe(expected) })
})

describe('interpret: the Status sentence and the causes no field carries', () => {
  const STATUS = 'Event "e1" is invalid: involvedObject.namespace: Invalid value: "zz-s3-ns": does not match event.namespace'
  const same = { field: 'involvedObject.namespace', message: 'Invalid value: "zz-s3-ns": does not match event.namespace', reason: 'FieldValueInvalid' }
  const other = { field: 'metadata.labels', message: 'label too long', reason: 'FieldValueInvalid' }

  it('one cause equal to what the sentence says: the sentence stands alone, the cause is not repeated', () => {
    expect(interpret([same], undefined, undefined, {}, STATUS)).toEqual({ also: [], fields: [], message: STATUS })
  })

  it('several causes: the ones the sentence says are dropped, the additional ones stay', () => {
    expect(interpret([same, other], undefined, undefined, {}, STATUS)).toEqual({ also: [{ field: 'metadata.labels', message: 'label too long' }], fields: [], message: STATUS })
  })

  it('no sentence: every cause stays, and there is no primary line', () => {
    const found = interpret([same, other], undefined, undefined, {})
    expect(found.also).toHaveLength(2)
    expect(found.message).toBeUndefined()
  })

  it('a field of the form is marked: the sentence is not added, the fields say it', () => {
    const schema = { properties: { replicas: { type: 'integer' } }, type: 'object' } as const
    const found = interpret([{ field: 'spec.replicas', message: 'Required value', reason: 'FieldValueRequired' }], schema, undefined, {}, 'Foo is invalid: spec.replicas: Required value')
    expect(found.fields).toHaveLength(1)
    expect(found.message).toBeUndefined()
  })
})
