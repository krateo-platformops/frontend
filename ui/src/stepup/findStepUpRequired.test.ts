import { describe, expect, it } from 'vitest'

import { findStepUpRequired, parseStepUpRequired } from './stepUpGate'

const TOKEN = 'krateo:step-up-required acr=gold capability=composition.delete; Deleting a composition'

describe('findStepUpRequired (a tool result\'s text)', () => {
  it('finds the demand as a substring, in the middle of the text', () => {
    expect(findStepUpRequired(`tool failed: Error from server (Invalid): denied request: ${TOKEN}`))
      .toEqual({ acr: 'gold', capability: 'composition.delete', label: 'Deleting a composition' })
  })

  it('finds it with no whitespace before it, e.g. inside a quoted error', () => {
    expect(findStepUpRequired(`{"error":"denied:${TOKEN}"}`)).toMatchObject({ acr: 'gold', capability: 'composition.delete' })
  })

  it('takes the label to the end of its line, and none when there is none', () => {
    expect(findStepUpRequired(`${TOKEN}\nnext line`)?.label).toBe('Deleting a composition')
    expect(findStepUpRequired('krateo:step-up-required acr=gold capability=x;')).toEqual({ acr: 'gold', capability: 'x' })
  })

  it('does not match text that only mentions the words, or a non-string', () => {
    expect(findStepUpRequired('this needs step-up-required acr=gold')).toBeNull()
    expect(findStepUpRequired('krateo:step-up-required acr=gold capability=x')).toBeNull()
    expect(findStepUpRequired('everything is fine')).toBeNull()
    expect(findStepUpRequired(undefined)).toBeNull()
    expect(findStepUpRequired({ text: TOKEN })).toBeNull()
  })

  it('the portal\'s own parser is not loosened: a token glued to other text is still not one', () => {
    expect(parseStepUpRequired(`denied:${TOKEN}`)).toBeNull()
    expect(findStepUpRequired(`denied:${TOKEN}`)).not.toBeNull()
  })
})
