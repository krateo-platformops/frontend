import { describe, expect, it } from 'vitest'

import { LIMIT, shortenDescription, shortenSchema } from './shorten-descriptions'

const sentence = (length: number, start = 'A') => `${start}${'b '.repeat(length).slice(0, length - 2)}.`

describe('shortenDescription', () => {
  it('leaves a description that fits as it is', () => {
    expect(shortenDescription(sentence(LIMIT))).toBe(sentence(LIMIT))
  })

  it('keeps as many whole sentences as fit', () => {
    const [one, two, three] = [sentence(50), sentence(75, 'C'), sentence(50, 'D')]
    expect(shortenDescription(`${one} ${two} ${three}`)).toBe(`${one} ${two}`)
  })

  it('cuts at a word a first sentence that is longer than the limit', () => {
    const cut = shortenDescription(`${sentence(225)} More.`)
    expect(cut.length).toBeLessThanOrEqual(LIMIT)
    expect(cut.endsWith('b…')).toBe(true)
  })

  it('does not end a sentence at an abbreviation or inside a name', () => {
    const text = `One of them, e.g. The value in spec.widgetData ${'x'.repeat(100)}. Next.`
    expect(shortenDescription(text)).toBe(text.slice(0, -' Next.'.length))
  })
})

describe('shortenSchema', () => {
  it('shortens the descriptions of schema nodes only', () => {
    const long = `${sentence(100)} ${sentence(100, 'C')}`
    const schema = {
      description: long,
      properties: { description: { description: long, type: 'string' }, list: { items: { default: { description: long }, description: long }, type: 'array' } },
    }
    shortenSchema(schema)
    expect(schema.description).toBe(sentence(100))
    expect(schema.properties.description).toEqual({ description: sentence(100), type: 'string' })
    expect(schema.properties.list.items).toEqual({ default: { description: long }, description: sentence(100) })
  })
})
