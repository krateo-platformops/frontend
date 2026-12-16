import { describe, expect, it } from 'vitest'

import type { Payload } from '../utils/types'

import { templateBodyOf } from './buildPayload'

const VALUES = { url: 'oci://registry.example/charts/shop', version: '1.3.0' }

describe('templateBodyOf', () => {
  it.each([['an empty body', {}], ['no body (undefined)', undefined], ['no body (null)', null]])('%s: the values the person typed', (_name, body) => {
    expect(templateBodyOf(body as Payload, VALUES)).toEqual(VALUES)
  })

  it('the body wins over a value of the same name; secret fields are left out', () => {
    expect(templateBodyOf({ url: 'body' }, { ...VALUES, token: 'x' }, [['token']])).toEqual({ url: 'body', version: '1.3.0' })
  })

  it('no values: the body as it is', () => {
    const body = { metadata: { name: 'n' } } as Payload
    expect(templateBodyOf(body, undefined)).toBe(body)
  })
})
