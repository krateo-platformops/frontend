import { describe, expect, it } from 'vitest'

import { nextStepAfterMerge } from './nextStep'

const nav = (...paths: string[]) => paths.map((path) => ({ path }))

describe('nextStepAfterMerge', () => {
  it('offers onboarding to a person whose navigation has the onboarding page', () => {
    expect(nextStepAfterMerge('blueprint', nav('/blueprints', '/blueprints/onboard'))).toEqual({ message: 'app.builder.host.next-onboard' })
  })

  it('offers Blueprints, where a composition is created, when onboarding is not theirs to open', () => {
    expect(nextStepAfterMerge('blueprint', nav('/blueprints'))).toEqual({ message: 'app.builder.host.next-create' })
  })

  it('never names a page the person cannot open', () => {
    expect(nextStepAfterMerge('blueprint', nav('/dashboard'))).toBeNull()
    expect(nextStepAfterMerge('blueprint', [])).toBeNull()
  })

  it('names no next step for another kind of draft', () => {
    expect(nextStepAfterMerge('page', nav('/blueprints', '/blueprints/onboard'))).toBeNull()
  })
})
