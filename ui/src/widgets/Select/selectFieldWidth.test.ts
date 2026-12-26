import { describe, expect, it } from 'vitest'

import { chosenFieldWidth, FIELD_MAX_WIDTH, FIELD_MIN_WIDTH, idleFieldWidth } from './selectFieldWidth'

describe('chosenFieldWidth', () => {
  it('stays at 170px with nothing chosen, so the row does not move while nobody has picked anything', () => {
    expect(chosenFieldWidth([])).toBe(FIELD_MIN_WIDTH)
    expect(FIELD_MIN_WIDTH).toBe(170)
  })

  it('is never narrower than 170px, whatever short value is chosen', () => {
    expect(chosenFieldWidth(['dev'])).toBe(FIELD_MIN_WIDTH)
  })

  it('grows for a long chosen value: 7.4px a character, the pill, and the mark and caret', () => {
    const width = chosenFieldWidth(['Senza valore, assegnato a un team'])
    expect(width).toBeGreaterThan(FIELD_MIN_WIDTH)
    expect(width).toBe(Math.ceil('Senza valore, assegnato a un team'.length * 7.4 + 34 + 40))
  })

  it('counts the prefix and every chosen pill', () => {
    const one = chosenFieldWidth(['Responsabile'])
    expect(chosenFieldWidth(['Responsabile'], 'Tag')).toBeGreaterThan(one)
    expect(chosenFieldWidth(['Responsabile', 'Senza valore'])).toBeGreaterThan(one)
  })

  it('is capped, so a long list of values does not take the whole row', () => {
    expect(chosenFieldWidth(Array.from({ length: 30 }, (_, index) => `namespace-${index}`))).toBe(FIELD_MAX_WIDTH)
  })
})

describe('idleFieldWidth', () => {
  it('stays 170px for a short placeholder, so the row does not move', () => {
    expect(idleFieldWidth('All owners')).toBe(FIELD_MIN_WIDTH)
  })

  it('grows for a placeholder that would be cut, 7.4px a character and the caret, with the prefix', () => {
    const text = 'Tutti i responsabili assegnati al team'
    expect(idleFieldWidth(text)).toBe(Math.ceil(text.length * 7.4 + 40))
    expect(idleFieldWidth(text, 'Responsabile')).toBeGreaterThan(idleFieldWidth(text))
  })

  it('is capped as a chosen value is', () => {
    expect(idleFieldWidth('x'.repeat(200))).toBe(FIELD_MAX_WIDTH)
  })
})
