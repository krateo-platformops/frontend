/** The navigate family: "I opened X" with no navigate that RAN raises the existing unbacked-claim notice. */
import { describe, expect, it } from 'vitest'

import { checkClaims, findClaims } from './claimCheck'

describe('navigate claims', () => {
  it.each([
    "I've opened the Portal Builder for you.",
    'I opened the builder.',
    "I'm opening the Portal Builder now.",
    'Opening the Blueprint Builder.',
    'I took you to the compositions page.',
    'I have taken you to the dashboard.',
  ])('flags %s with nothing behind it', (text) => {
    expect(checkClaims(text, [])[0]).toMatchObject({ family: 'navigate', outcome: 'missing' })
  })

  it('flags a claim whose navigate was refused, naming the reason', () => {
    const [claim] = checkClaims("I've opened the Portal Builder.", [{ outcome: 'refused', reason: 'this page isn’t available here', verb: 'navigate' }])
    expect(claim).toMatchObject({ family: 'navigate', outcome: 'refused', reason: 'this page isn’t available here' })
  })

  it('is backed by a navigate that ran', () => {
    expect(checkClaims("I've opened the Portal Builder.", [{ outcome: 'applied', verb: 'navigate' }])).toEqual([])
  })

  it.each([
    'I can open the Portal Builder if you like.',
    'Shall I open the builder?',
    'Once I open the builder, you can drag cards.',
    "I haven't opened anything yet.",
    "I've opened a pull request for review.",
    "I've opened it in the preview drawer.",
    'To open the builder, use the menu.',
  ])('never flags %s as a navigate claim', (text) => {
    expect(findClaims(text).map((claim) => claim.family)).not.toContain('navigate')
  })
})
