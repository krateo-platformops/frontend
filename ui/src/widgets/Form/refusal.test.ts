import { describe, expect, it } from 'vitest'

import { fieldPathOf, readableMessage } from './refusal'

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
